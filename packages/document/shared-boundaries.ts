import type { Project } from "./index";
import { roomTiles } from "./spatial";
export type SharedWall = {
  id: string;
  rooms: [string, string];
  edges: [string, string];
  from: [number, number];
  to: [number, number];
  floor: number;
  height: number;
  thickness: number;
  spans: [{ start: number; end: number }, { start: number; end: number }];
};
/** One physical interval links two stable room boundaries, with independent finishes on each side. */
export function deriveSharedWalls(doc: Pick<Project, "nodes">): SharedWall[] {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  // The GLB exporter wraps published rooms in transform-neutral containers.
  // They still share the authored coordinate frame; other grouped rooms do not.
  const neutralContainer = (
    id: string | null,
    seen = new Set<string>(),
  ): boolean => {
    if (!id) return true;
    const node = nodes.get(id);
    if (
      !node?.geometryBaked ||
      node.roomConfig ||
      seen.has(id) ||
      node.matrix.some(
        (value, axis) => Math.abs(value - (axis % 5 === 0 ? 1 : 0)) > 1e-6,
      )
    )
      return false;
    seen.add(id);
    return neutralContainer(node.parentId, seen);
  };
  const rooms = doc.nodes.filter(
      (n) =>
        n.roomConfig &&
        (!n.parentId || (n.geometryBaked && neutralContainer(n.parentId))),
    ),
    result: SharedWall[] = [];
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i],
        b = rooms[j],
        ca = a.roomConfig!,
        cb = b.roomConfig!;
      if (
        Math.abs(a.matrix[13] - b.matrix[13]) > 0.001 ||
        Math.abs(ca.height - cb.height) > 0.001
      )
        continue;
      // Parametric apartment operations accept translation-only room transforms.
      if (
        [a, b].some((n) =>
          n.matrix.some(
            (v, k) =>
              ![12, 13, 14].includes(k) &&
              Math.abs(v - ([0, 5, 10, 15].includes(k) ? 1 : 0)) > 1e-6,
          ),
        )
      )
        continue;
      for (const ea of roomTiles(ca).edges)
        for (const eb of roomTiles(cb).edges) {
          if (
            !(
              { north: "south", south: "north", east: "west", west: "east" }[
                ea.side
              ] === eb.side
            )
          )
            continue;
          const h = ea.horizontal,
            ac = h ? ea.z + a.matrix[14] : ea.x + a.matrix[12],
            bc = h ? eb.z + b.matrix[14] : eb.x + b.matrix[12];
          const gap =
            (bc - ac) * (["east", "south"].includes(ea.side) ? 1 : -1);
          if (gap < 0.049 || gap > Math.max(ca.thickness, cb.thickness) + 0.002)
            continue;
          const au = h ? ea.x + a.matrix[12] : ea.z + a.matrix[14],
            bu = h ? eb.x + b.matrix[12] : eb.z + b.matrix[14],
            start = Math.max(au, bu),
            end = Math.min(au + ea.length, bu + eb.length);
          if (end - start < 0.01) continue;
          result.push({
            id: [ea.id, eb.id].sort().join("/"),
            rooms: [a.id, b.id],
            edges: [ea.id, eb.id],
            from: h ? [start, (ac + bc) / 2] : [(ac + bc) / 2, start],
            to: h ? [end, (ac + bc) / 2] : [(ac + bc) / 2, end],
            floor: a.matrix[13],
            height: ca.height,
            thickness: gap,
            spans: [
              { start: start - au, end: end - au },
              { start: start - bu, end: end - bu },
            ],
          });
        }
    }
  return result;
}
export function roomSharedSpans(walls: SharedWall[], roomId: string) {
  return walls.flatMap((w) => {
    const i = w.rooms.indexOf(roomId);
    return i < 0 ? [] : [{ edge: w.edges[i], ...w.spans[i], gap: w.thickness }];
  });
}
