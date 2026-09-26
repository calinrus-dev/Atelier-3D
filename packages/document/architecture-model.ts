import { z } from "zod";
import { Matrix4, Vector3 } from "three";
import type { Project } from "./index";
import { roomTiles, edgeForOpening, openingSchema } from "./spatial";
import { deriveSharedWalls } from "./shared-boundaries";
const point = z.tuple([
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
]);
const face = z.object({
  roomId: z.string(),
  edgeId: z.string(),
  start: z.number().finite(),
  end: z.number().finite(),
  enabled: z.boolean(),
});
export const architectureSchema = z.object({
  version: z.literal(1),
  source: z.string().max(1000000),
  walls: z
    .array(
      z.object({
        id: z.string().max(800),
        from: point,
        to: point,
        height: z.number().positive(),
        thickness: z.number().positive(),
        faces: z.array(face).min(1).max(2),
        openings: z
          .array(
            openingSchema.extend({
              roomId: z.string(),
              width: z.number().positive().max(15),
            }),
          )
          .max(256),
      }),
    )
    .max(10000),
});
export type Architecture = z.infer<typeof architectureSchema>;
export function architectureSource(doc: Pick<Project, "nodes">) {
  return JSON.stringify(
    doc.nodes
      .filter((n) => n.roomConfig)
      .map((n) => [n.id, n.parentId, n.matrix, n.roomConfig]),
  );
}
/** Persist each physical interval once. Faces keep their room's independent finish. */
export function buildArchitecture(doc: Pick<Project, "nodes">): Architecture {
  const shared = deriveSharedWalls(doc),
    walls: Architecture["walls"] = [],
    nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const world = (id: string): Matrix4 => {
    const n = nodes.get(id)!;
    const m = new Matrix4().fromArray(n.matrix);
    return n.parentId ? m.premultiply(world(n.parentId)) : m;
  };
  const openings = (
    roomId: string,
    edgeId: string,
    start: number,
    end: number,
  ) => {
    const room = nodes.get(roomId)!.roomConfig!,
      edges = roomTiles(room).edges;
    return (room.openings ?? [])
      .filter(
        (o) =>
          edgeForOpening(edges, o)?.id === edgeId &&
          o.offset < end - 1e-6 &&
          o.offset + o.width > start + 1e-6,
      )
      .map((o) => ({
        ...o,
        roomId,
        offset: Math.max(0, o.offset - start),
        width: Math.min(end, o.offset + o.width) - Math.max(start, o.offset),
      }));
  };
  for (const wall of shared) {
    const faces = wall.rooms.map((roomId, i) => {
      const r = nodes.get(roomId)!.roomConfig!,
        edge = roomTiles(r).edges.find((e) => e.id === wall.edges[i])!;
      return {
        roomId,
        edgeId: edge.id,
        ...wall.spans[i],
        enabled: r.walls[["north", "east", "south", "west"].indexOf(edge.side)],
      };
    });
    const seen = new Set<string>();
    walls.push({
      id: `shared:${wall.id}`,
      from: [wall.from[0], wall.floor, wall.from[1]],
      to: [wall.to[0], wall.floor, wall.to[1]],
      height: wall.height,
      thickness: wall.thickness,
      faces,
      openings: faces
        .flatMap((f) => openings(f.roomId, f.edgeId, f.start, f.end))
        .filter((o) => {
          const key = o.link ?? o.id;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
    });
  }
  for (const n of doc.nodes) {
    if (!n.roomConfig) continue;
    const r = n.roomConfig,
      m = world(n.id);
    for (const edge of roomTiles(r).edges) {
      const occupied = walls
        .flatMap((w) =>
          w.faces.filter((f) => f.roomId === n.id && f.edgeId === edge.id),
        )
        .sort((a, b) => a.start - b.start);
      let cursor = 0,
        part = 0;
      const add = (start: number, end: number) => {
        if (end - start < 1e-5) return;
        const at = (distance: number) =>
          new Vector3(
            edge.x + (edge.horizontal ? distance : 0),
            0,
            edge.z + (edge.horizontal ? 0 : distance),
          )
            .applyMatrix4(m)
            .toArray();
        const height =
          r.height * new Vector3().setFromMatrixColumn(m, 1).length();
        const normalScale = new Vector3()
          .setFromMatrixColumn(m, edge.horizontal ? 2 : 0)
          .length();
        walls.push({
          id: `wall:${n.id}:${edge.id}:${part++}`,
          from: at(start),
          to: at(end),
          height,
          thickness: r.thickness * normalScale,
          faces: [
            {
              roomId: n.id,
              edgeId: edge.id,
              start,
              end,
              enabled:
                r.walls[["north", "east", "south", "west"].indexOf(edge.side)],
            },
          ],
          openings: openings(n.id, edge.id, start, end),
        });
      };
      for (const span of occupied) {
        add(cursor, span.start);
        cursor = Math.max(cursor, span.end);
      }
      add(cursor, edge.length);
    }
  }
  return { version: 1, source: architectureSource(doc), walls };
}
export function architectureModel(
  doc: Pick<Project, "nodes" | "architecture">,
) {
  return doc.architecture?.source === architectureSource(doc)
    ? doc.architecture
    : buildArchitecture(doc);
}
export function syncArchitecture(doc: Project, force = false) {
  if (!doc.nodes.some((n) => n.roomConfig)) {
    delete doc.architecture;
    return;
  }
  if (force || doc.architecture?.source !== architectureSource(doc))
    doc.architecture = buildArchitecture(doc);
}
