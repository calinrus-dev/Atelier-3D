import { z } from "zod";
import type { Project, RoomConfig, SceneNode } from "../document";
import { syncArchitecture } from "../document/architecture-model";
import { withUnknownFields } from "../document/format";
import { transformLocked } from "../document/selection";
import { deriveSharedWalls } from "../document/shared-boundaries";
import {
  edgeForOpening,
  openingSchema,
  roomTiles,
  validateRoomShape,
  type Opening,
  type WallEdge,
} from "../document/spatial";
import { t } from "../i18n";
import { configureRoom } from "./architecture";

const fields = openingSchema
  .omit({ id: true, link: true, owner: true })
  .partial();
export const wallOpeningEditSchema = z.discriminatedUnion("action", [
  fields
    .extend({
      action: z.literal("insert"),
      kind: openingSchema.shape.kind,
      wall: openingSchema.shape.wall,
    })
    .strict(),
  fields
    .extend({ action: z.literal("update"), id: openingSchema.shape.id })
    .strict(),
  z
    .object({ action: z.literal("remove"), id: openingSchema.shape.id })
    .strict(),
]);
export type WallOpeningEdit = z.infer<typeof wallOpeningEditSchema>;
type Peer = {
  node: SceneNode;
  edge: string;
  start: number;
  end: number;
  // Add this distance to the source opening's offset to reach the peer face.
  shift: number;
};
const tolerance = 0.000001;
function assertWritable(nodes: SceneNode[], room: SceneNode) {
  if (transformLocked(nodes, room.id))
    throw Error(t("«{0}» está bloqueado.", [room.name]));
}
function peersFor(doc: Project, roomId: string, edge: WallEdge): Peer[] {
  return deriveSharedWalls(doc).flatMap((wall) => {
    const side = wall.rooms.indexOf(roomId);
    if (side < 0 || wall.edges[side] !== edge.id) return [];
    const peer = 1 - side,
      span = wall.spans[side];
    return [
      {
        node: doc.nodes.find((n) => n.id === wall.rooms[peer])!,
        edge: wall.edges[peer],
        ...span,
        shift: wall.spans[peer].start - span.start,
      },
    ];
  });
}
function fitOpening(
  node: SceneNode,
  edge: string,
  opening: Opening,
  previous?: Opening,
) {
  const config = node.roomConfig!;
  const edges = roomTiles(config).edges;
  const boundary = edgeForOpening(edges, { wall: edge });
  if (
    !boundary ||
    !config.walls[["north", "east", "south", "west"].indexOf(boundary.side)]
  ) {
    throw Error(t("El tramo de pared está desactivado o no existe."));
  }
  const others = (config.openings ?? []).filter((o) => o.id !== previous?.id);
  if (others.length >= 100)
    throw Error(t("La estancia ya tiene el máximo de huecos."));
  validateRoomShape({
    ...config,
    openings: [...others, { ...opening, wall: boundary.id }],
  });
}
function placement(
  nodes: SceneNode[],
  room: SceneNode,
  edge: WallEdge,
  peers: Peer[],
  opening: Opening,
  prior?: Opening,
) {
  fitOpening(room, edge.id, opening, prior);
  const start = opening.offset,
    end = start + opening.width;
  const touched = peers.filter(
    (p) => end > p.start + tolerance && start < p.end - tolerance,
  );
  if (!touched.length) return undefined;
  const peer = touched[0];
  if (
    touched.length !== 1 ||
    start < peer.start - tolerance ||
    end > peer.end + tolerance
  ) {
    throw Error(
      t(
        "El hueco debe quedar en un solo tramo de pared compartida o exterior.",
      ),
    );
  }
  assertWritable(nodes, peer.node);
  const twin = prior?.link
    ? peer.node.roomConfig!.openings?.find((o) => o.link === prior.link)
    : undefined;
  fitOpening(
    peer.node,
    peer.edge,
    { ...opening, id: twin?.id ?? opening.id, offset: start + peer.shift },
    twin,
  );
  return peer;
}
// Valid placements change only at jambs, the ends of the wall and shared
// spans. Try the centre first, then the centres and limits of these intervals.
function candidateOffsets(
  room: RoomConfig,
  edge: WallEdge,
  peers: Peer[],
  opening: Opening,
) {
  const min = 0.04,
    max = edge.length - opening.width - min;
  const cuts = new Set([min, max]);
  function obstacles(config: RoomConfig, wall: string, shift = 0) {
    const edges = roomTiles(config).edges;
    for (const o of config.openings ?? []) {
      if (edgeForOpening(edges, o)?.id !== wall || o.id === opening.id)
        continue;
      if (
        o.sill + o.height + 0.04 <= opening.sill ||
        opening.sill + opening.height + 0.04 <= o.sill
      )
        continue;
      cuts.add(o.offset - shift - opening.width - 0.04);
      cuts.add(o.offset + o.width - shift + 0.04);
    }
  }
  obstacles(room, edge.id);
  for (const peer of peers) {
    for (const cut of [peer.start, peer.end]) {
      cuts.add(cut);
      cuts.add(cut - opening.width);
    }
    cuts.add(0.04 - peer.shift);
    const length = roomTiles(peer.node.roomConfig!).edges.find(
      (e) => e.id === peer.edge,
    )!.length;
    cuts.add(length - opening.width - 0.04 - peer.shift);
    obstacles(peer.node.roomConfig!, peer.edge, peer.shift);
  }
  const sorted = [...cuts]
    .filter((c) => c >= min && c <= max)
    .sort((a, b) => a - b);
  const midpoints = sorted
    .slice(1)
    .map((end, i) => ({ width: end - sorted[i], mid: (end + sorted[i]) / 2 }))
    .sort((a, b) => b.width - a.width)
    .map((s) => s.mid);
  return [
    ...new Set([(edge.length - opening.width) / 2, ...midpoints, ...sorted]),
  ];
}

const openOpeningSchema = withUnknownFields(openingSchema, "keep");
/** The edited opening with the unknown fields of its stored version. The other
 * face is a copy of the source, so its own fields come from here too. Parsing
 * restores the key order of a reopened document, which the bake hash covers. */
function withStoredFields(stored: Opening | undefined, edited: Opening) {
  const next = openingSchema.parse(edited);
  if (!stored) return next;
  const { leaf, link: _link, owner: _owner, ...fields } = stored;
  return openOpeningSchema.parse({
    ...fields,
    ...next,
    ...(next.leaf && { leaf: { ...leaf, ...next.leaf } }),
  });
}

/** Edit one physical opening on the draft. A shared wall has one linked pair
 * and one owner for frames, glass and the interactive leaf. */
export function applyWallOpening(
  doc: Project,
  roomId: string,
  input: WallOpeningEdit,
): string {
  const edit = wallOpeningEditSchema.parse(input);
  const room = doc.nodes.find((n) => n.id === roomId && n.roomConfig);
  if (!room?.roomConfig) throw Error(t("No se encuentra la estancia"));
  assertWritable(doc.nodes, room);
  const config = room.roomConfig;
  const previous =
    edit.action === "insert"
      ? undefined
      : config.openings?.find((o) => o.id === edit.id);
  if (edit.action !== "insert" && !previous)
    throw Error(t("No se encuentra el hueco en esta estancia."));
  const oldPeers = previous?.link
    ? doc.nodes.filter(
        (n) =>
          n.id !== roomId &&
          n.roomConfig?.openings?.some((o) => o.link === previous.link),
      )
    : [];
  oldPeers.forEach((n) => assertWritable(doc.nodes, n));
  const openings = (config.openings ?? []).filter((o) => o.id !== previous?.id);
  let next: Opening | undefined, peer: Peer | undefined;
  if (edit.action !== "remove") {
    const wall = edit.wall ?? previous!.wall;
    const edge = edgeForOpening(roomTiles(config).edges, { wall });
    if (
      !edge ||
      !config.walls[["north", "east", "south", "west"].indexOf(edge.side)]
    )
      throw Error(t("El tramo de pared está desactivado o no existe."));
    const kind = edit.kind ?? previous!.kind;
    const changedKind = previous?.kind !== kind;
    const sill =
      edit.sill ??
      (!changedKind
        ? previous!.sill
        : kind === "window"
          ? Math.min(0.9, config.height - 1.3)
          : 0);
    next = openingSchema.parse({
      id: previous?.id ?? crypto.randomUUID(),
      kind,
      wall: edge.id,
      width:
        edit.width ??
        previous?.width ??
        Math.min(kind === "window" ? 1.4 : 1, edge.length - 0.08),
      height:
        edit.height ??
        previous?.height ??
        Math.min(kind === "window" ? 1.2 : 2.1, config.height - sill - 0.04),
      offset: edit.offset ?? previous?.offset ?? 0,
      sill,
      frame: edit.frame ?? previous?.frame ?? kind !== "passage",
      glass: edit.glass ?? (!changedKind ? previous!.glass : kind === "window"),
      leaf:
        edit.leaf ??
        (!changedKind
          ? previous!.leaf
          : kind === "door"
            ? { enabled: true, angle: 0, hinge: "start", color: "#c8b99e" }
            : undefined),
    });
    if ((next.leaf && kind !== "door") || (next.glass && kind !== "window"))
      throw Error(
        t("La hoja corresponde a una puerta y el vidrio a una ventana."),
      );
    const peers = peersFor(doc, roomId, edge);
    if (edit.action === "insert" && edit.offset === undefined) {
      // Try both faces before choosing a position, including legacy unpaired openings.
      let found = false;
      for (const offset of candidateOffsets(config, edge, peers, next)) {
        next.offset = offset;
        try {
          peer = placement(doc.nodes, room, edge, peers, next);
          found = true;
          break;
        } catch {
          /* Try the next free interval. */
        }
      }
      if (!found)
        throw Error(
          t("No hay espacio libre para este hueco en el tramo elegido."),
        );
    } else {
      peer = placement(doc.nodes, room, edge, peers, next, previous);
    }
    if (peer) {
      next.link = previous?.link ?? crypto.randomUUID();
      // An existing door pivot can already be referenced by an option or a
      // camera. Keep its authored face when repairing a legacy one-sided cut.
      next.owner =
        previous && !previous.link
          ? true
          : (previous?.owner ?? roomId < peer.node.id);
    }
  }

  // configureRoom regenerates the interactive leaf and can reject a connected
  // room. Publish the detached draft only after every check succeeds.
  const draft = { ...doc, nodes: doc.nodes.map((n) => ({ ...n })) };
  for (const old of oldPeers) {
    if (peer?.node.id === old.id) continue;
    const node = draft.nodes.find((n) => n.id === old.id)!;
    node.roomConfig = {
      ...node.roomConfig!,
      openings: node.roomConfig!.openings!.filter(
        (o) => o.link !== previous!.link,
      ),
    };
  }
  if (next && peer) {
    const node = draft.nodes.find((n) => n.id === peer.node.id)!;
    const twin = previous?.link
      ? peer.node.roomConfig!.openings?.find((o) => o.link === previous.link)
      : undefined;
    const mirror = {
      ...next,
      id: twin?.id ?? crypto.randomUUID(),
      wall: peer.edge,
      offset: next.offset + peer.shift,
      owner: !next.owner,
    };
    node.roomConfig = {
      ...node.roomConfig!,
      openings: twin
        ? node.roomConfig!.openings!.map((o) => (o.id === twin.id ? mirror : o))
        : [...(node.roomConfig!.openings ?? []), mirror],
    };
  }
  // Keep the display order and the existing IDs on edits from either face.
  const result =
    next && previous
      ? config.openings!.map((o) => (o.id === previous.id ? next! : o))
      : next
        ? [...openings, next]
        : openings;
  configureRoom(draft.nodes, roomId, { ...config, openings: result });
  // Both the edit and configureRoom rebuild openings and wall references.
  for (const { id, roomConfig: stored } of doc.nodes) {
    const node = draft.nodes.find((n) => n.id === id);
    if (!stored || !node?.roomConfig || node.roomConfig === stored) continue;
    const { openings, wallRefs } = node.roomConfig;
    node.roomConfig = {
      ...node.roomConfig,
      openings: openings?.map((o) =>
        withStoredFields(
          stored.openings?.find((v) => v.id === o.id),
          o,
        ),
      ),
      wallRefs: wallRefs?.map((ref) => ({
        ...stored.wallRefs?.find((v) => v.id === ref.id),
        ...ref,
      })),
    };
  }
  syncArchitecture(draft);
  doc.nodes = draft.nodes;
  doc.architecture = draft.architecture;
  return next?.id ?? previous!.id;
}
