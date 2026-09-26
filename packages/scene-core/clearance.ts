import { Matrix4, Vector3 } from "three";
import type { Project } from "../document";
import { roomTiles, edgeForOpening } from "../document/spatial";
export function clearanceWarnings(doc: Project, minimum = 0.8) {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const world = (id: string): Matrix4 => {
    const n = nodes.get(id)!;
    const m = new Matrix4().fromArray(n.matrix);
    return n.parentId ? world(n.parentId).multiply(m) : m;
  };
  const warnings: { room: string; name: string; width: number }[] = [],
    links = new Set<string>();
  for (const n of doc.nodes) {
    if (!n.roomConfig) continue;
    const r = n.roomConfig,
      edges = roomTiles(r).edges,
      m = world(n.id);
    for (const o of r.openings ?? []) {
      if (o.kind === "window" || (o.link && links.has(o.link))) continue;
      if (o.link) links.add(o.link);
      const e = edgeForOpening(edges, o);
      if (!e) continue;
      const width =
        o.width *
        new Vector3().setFromMatrixColumn(m, e.horizontal ? 0 : 2).length();
      if (width < minimum - 1e-6)
        warnings.push({
          room: n.id,
          name: `${n.name} · ${o.kind === "door" ? "Puerta" : "Paso"}`,
          width,
        });
    }
  }
  return warnings;
}
