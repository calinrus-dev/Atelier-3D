import { t as uiText } from "../i18n";
import { z } from "zod";
export const cellSchema = z.object({
  x: z.number().finite().min(-100).max(100),
  z: z.number().finite().min(-100).max(100),
  width: z.number().min(0.01).max(60),
  depth: z.number().min(0.01).max(60),
});
export const openingSchema = z.object({
  id: z.string().min(1).max(120),
  link: z.string().max(120).optional(),
  wall: z.string().min(1).max(180),
  kind: z.enum(["door", "window", "passage"]),
  offset: z.number().min(0).max(120),
  width: z.number().min(0.3).max(15),
  height: z.number().min(0.3).max(7),
  sill: z.number().min(0).max(6),
  frame: z.boolean(),
  glass: z.boolean(),
  owner: z.boolean().optional(),
  leaf: z
    .object({
      enabled: z.boolean(),
      angle: z.number().min(-170).max(170),
      hinge: z.enum(["start", "end"]),
      color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    })
    .optional(),
});
export const wallRefSchema = z.object({
  id: z.string().min(1).max(180),
  side: z.enum(["north", "east", "south", "west"]),
  x: z.number().finite(),
  z: z.number().finite(),
  length: z.number().positive(),
});
export type Cell = z.infer<typeof cellSchema>;
export type Opening = z.infer<typeof openingSchema>;
export type Side = "north" | "east" | "south" | "west";
export type RoomShape = {
  width: number;
  depth: number;
  height: number;
  cells?: Cell[];
  openings?: Opening[];
  wallRefs?: z.infer<typeof wallRefSchema>[];
  slabOpenings?: {
    id: string;
    x: number;
    z: number;
    width: number;
    depth: number;
    surface: "floor" | "ceiling" | "both";
  }[];
};
export type WallEdge = {
  id: string;
  side: Side;
  x: number;
  z: number;
  length: number;
  horizontal: boolean;
};
const rounded = (n: number) => Math.round(n * 1e5) / 1e5;
export const roomCells = (room: RoomShape): Cell[] =>
  room.cells ?? [
    {
      x: -room.width / 2,
      z: -room.depth / 2,
      width: room.width,
      depth: room.depth,
    },
  ];
export function insideRoom(
  room: RoomShape,
  x: number,
  z: number,
  tolerance = 0,
) {
  return roomCells(room).some(
    (c) =>
      x >= c.x - tolerance &&
      x <= c.x + c.width + tolerance &&
      z >= c.z - tolerance &&
      z <= c.z + c.depth + tolerance,
  );
}
/** Coordinate compression computes the actual union, including concave rooms. */
export function roomTiles(room: RoomShape) {
  const cells = roomCells(room),
    xs = [
      ...new Set(cells.flatMap((c) => [rounded(c.x), rounded(c.x + c.width)])),
    ].sort((a, b) => a - b),
    zs = [
      ...new Set(cells.flatMap((c) => [rounded(c.z), rounded(c.z + c.depth)])),
    ].sort((a, b) => a - b);
  const filled = (i: number, j: number) =>
    i >= 0 &&
    j >= 0 &&
    i < xs.length - 1 &&
    j < zs.length - 1 &&
    insideRoom(room, (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
  const tiles: Cell[] = [],
    edges: WallEdge[] = [];
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      if (!filled(i, j)) continue;
      tiles.push({
        x: xs[i],
        z: zs[j],
        width: xs[i + 1] - xs[i],
        depth: zs[j + 1] - zs[j],
      });
      for (const [side, di, dj] of [
        ["north", 0, -1],
        ["east", 1, 0],
        ["south", 0, 1],
        ["west", -1, 0],
      ] as const) {
        if (filled(i + di, j + dj)) continue;
        const horizontal = side === "north" || side === "south";
        edges.push({
          id: "",
          side,
          horizontal,
          x: xs[i + (side === "east" ? 1 : 0)],
          z: zs[j + (side === "south" ? 1 : 0)],
          length: horizontal ? xs[i + 1] - xs[i] : zs[j + 1] - zs[j],
        });
      }
    }
  edges.sort(
    (a, b) =>
      a.side.localeCompare(b.side) ||
      (a.horizontal ? a.z - b.z || a.x - b.x : a.x - b.x || a.z - b.z),
  );
  const merged: WallEdge[] = [];
  for (const e of edges) {
    const p = merged.at(-1);
    if (
      p &&
      p.side === e.side &&
      Math.abs(e.horizontal ? p.z - e.z : p.x - e.x) < 1e-5 &&
      Math.abs(e.horizontal ? p.x + p.length - e.x : p.z + p.length - e.z) <
        1e-5
    )
      p.length += e.length;
    else merged.push({ ...e });
  }
  for (const e of merged) {
    const ref = room.wallRefs?.find(
      (r) =>
        r.side === e.side &&
        Math.abs(r.x - e.x) < 1e-5 &&
        Math.abs(r.z - e.z) < 1e-5 &&
        Math.abs(r.length - e.length) < 1e-5,
    );
    e.id =
      ref?.id ??
      `${e.side}:${rounded(e.x)}:${rounded(e.z)}:${rounded(e.length)}`;
  }
  return { tiles, edges: merged };
}
/** Keep semantic wall IDs through dimension changes. Ambiguous topology edits require a new wall. */
export function stabilizeWalls(
  previous: RoomShape | undefined,
  next: RoomShape,
) {
  const before = previous ? roomTiles(previous).edges : [],
    after = roomTiles({ ...next, wallRefs: undefined }).edges,
    used = new Set<string>();
  const mapping = new Map<string, string>();
  const wallRefs = after.map((e) => {
    const candidates = before.filter(
      (b) => b.side === e.side && !used.has(b.id),
    );
    const exact = candidates.find(
      (b) =>
        Math.abs(b.x - e.x) < 1e-5 &&
        Math.abs(b.z - e.z) < 1e-5 &&
        Math.abs(b.length - e.length) < 1e-5,
    );
    const match =
      exact ??
      (candidates.length === 1 &&
      after.filter((a) => a.side === e.side).length === 1
        ? candidates[0]
        : undefined);
    const existing =
      match && previous?.wallRefs?.find((r) => r.id === match.id);
    const id = existing?.id ?? crypto.randomUUID();
    if (match) {
      used.add(match.id);
      mapping.set(match.id, id);
    }
    mapping.set(e.id, id);
    return { id, side: e.side, x: e.x, z: e.z, length: e.length };
  });
  return {
    ...next,
    wallRefs,
    openings: next.openings?.map((o) => ({
      ...o,
      wall: mapping.get(o.wall) ?? o.wall,
    })),
  };
}
export const roomArea = (room: RoomShape) =>
  roomTiles(room).tiles.reduce((sum, c) => sum + c.width * c.depth, 0);
export function edgeForOpening(
  edges: WallEdge[],
  opening: Pick<Opening, "wall">,
) {
  return (
    edges.find((e) => e.id === opening.wall) ??
    (edges.filter((e) => e.side === opening.wall).length === 1
      ? edges.find((e) => e.side === opening.wall)
      : undefined)
  );
}
export function validateRoomShape(room: RoomShape) {
  const { tiles, edges } = roomTiles(room);
  if (!tiles.length) throw Error(uiText("La estancia no tiene superficie"));
  const visited = new Set([0]);
  for (let changed = true; changed;) {
    changed = false;
    tiles.forEach((b, j) => {
      if (visited.has(j)) return;
      for (const i of visited) {
        const a = tiles[i];
        const dx = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
          dz = Math.min(a.z + a.depth, b.z + b.depth) - Math.max(a.z, b.z);
        if ((dx > 1e-5 && dz >= -1e-5) || (dz > 1e-5 && dx >= -1e-5)) {
          visited.add(j);
          changed = true;
          break;
        }
      }
    });
  }
  if (visited.size !== tiles.length)
    throw Error(
      uiText(
        "Los espacios deben compartir un lado; no pueden quedar islas separadas",
      ),
    );
  const ids = new Set<string>();
  const holes = new Set<string>();
  for (const hole of room.slabOpenings ?? []) {
    if (
      holes.has(hole.id) ||
      !roomContainsRectangle(
        room,
        hole.x,
        hole.x + hole.width,
        hole.z,
        hole.z + hole.depth,
        0,
      )
    )
      throw Error(
        uiText("El hueco de forjado debe quedar dentro de la estancia."),
      );
    holes.add(hole.id);
  }
  for (const o of room.openings ?? []) {
    const edge = edgeForOpening(edges, o);
    if (ids.has(o.id)) throw Error(uiText("Hueco duplicado"));
    ids.add(o.id);
    if (
      !edge ||
      o.offset + o.width > edge.length - 0.04 ||
      o.offset < 0.04 ||
      o.sill + o.height > room.height - 0.04
    )
      throw Error(
        uiText(
          "El hueco debe quedar dentro de la pared, con al menos 4 cm de margen",
        ),
      );
    if (o.kind !== "window" && o.sill !== 0)
      throw Error(uiText("Las puertas y pasos deben comenzar en el suelo"));
    for (const other of room.openings ?? [])
      if (
        other.id !== o.id &&
        edgeForOpening(edges, other)?.id === edge.id &&
        o.offset < other.offset + other.width + 0.04 &&
        o.offset + o.width + 0.04 > other.offset &&
        o.sill < other.sill + other.height + 0.04 &&
        o.sill + o.height + 0.04 > other.sill
      )
        throw Error(uiText("Los huecos no pueden solaparse"));
  }
}

/** Entire footprint must be covered; four corners are insufficient for a U shape. */
export function roomContainsRectangle(
  room: RoomShape,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  tolerance = 0.012,
) {
  const area =
    Math.max(0, maxX - minX - 2 * tolerance) *
    Math.max(0, maxZ - minZ - 2 * tolerance);
  const covered = roomTiles(room).tiles.reduce(
    (sum, c) =>
      sum +
      Math.max(
        0,
        Math.min(maxX - tolerance, c.x + c.width) -
          Math.max(minX + tolerance, c.x),
      ) *
        Math.max(
          0,
          Math.min(maxZ - tolerance, c.z + c.depth) -
            Math.max(minZ + tolerance, c.z),
        ),
    0,
  );
  return covered >= area - 1e-6;
}
