import { Matrix4, Vector3 } from "three";
import type { Project } from "../document";
import { roomArea, roomTiles } from "../document/spatial";
import { budgetLines } from "./budget";

export function roomQuantities(doc: Project) {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const visible = new Map(doc.nodes.map((n) => [n.id, n.visible]));
  for (const option of doc.options) {
    const value = option.values.find(
      (v) => v.id === (doc.selections[option.id] ?? option.initial),
    );
    if (!value) continue;
    if (option.kind === "visibility")
      visible.set(option.nodeId, value.visible ?? true);
    if (option.kind === "model") {
      for (const id of value.hideNodes ?? []) visible.set(id, false);
      for (const id of value.showNodes ?? []) visible.set(id, true);
    }
  }
  const world = (id: string): Matrix4 => {
    const n = nodes.get(id)!;
    const m = new Matrix4().fromArray(n.matrix);
    return n.parentId ? m.premultiply(world(n.parentId)) : m;
  };
  const shown = (id: string): boolean => {
    const n = nodes.get(id)!;
    return visible.get(id) !== false && (!n.parentId || shown(n.parentId));
  };
  const areaScale = (m: Matrix4, a: number, b: number) =>
    new Vector3()
      .setFromMatrixColumn(m, a)
      .cross(new Vector3().setFromMatrixColumn(m, b))
      .length();
  return doc.nodes
    .filter((n) => n.roomConfig && shown(n.id))
    .map((n) => {
      const r = n.roomConfig!,
        m = world(n.id),
        tiles = roomTiles(r),
        floorScale = areaScale(m, 0, 2);
      const holes = (r.slabOpenings ?? []).filter(
        (o) => o.surface !== "ceiling",
      );
      const cuts = tiles.tiles.flatMap((c) =>
        holes.flatMap((h) => {
          const x = Math.max(c.x, h.x),
            z = Math.max(c.z, h.z),
            right = Math.min(c.x + c.width, h.x + h.width),
            bottom = Math.min(c.z + c.depth, h.z + h.depth);
          return right > x && bottom > z
            ? [{ x, z, width: right - x, depth: bottom - z }]
            : [];
        }),
      );
      const floorGross = roomArea(r) * floorScale;
      const floorNet =
        floorGross -
        (cuts.length ? roomArea({ ...r, cells: cuts }) * floorScale : 0);
      let wallsGross = 0,
        openings = 0;
      for (const edge of tiles.edges) {
        if (!r.walls[["north", "east", "south", "west"].indexOf(edge.side)])
          continue;
        const k = areaScale(m, edge.horizontal ? 0 : 2, 1);
        wallsGross += edge.length * r.height * k;
        for (const o of r.openings ?? [])
          if (o.wall === edge.id || o.wall === edge.side)
            openings += o.width * o.height * k;
      }
      return {
        id: n.id,
        name: n.name,
        elevation: new Vector3().setFromMatrixPosition(m).y,
        floorGross,
        floorNet,
        wallsGross,
        wallsNet: Math.max(0, wallsGross - openings),
        openings,
      };
    });
}

// Neutralize spreadsheet formulas even when the source name starts with whitespace.
export function csvCell(value: string | number | null) {
  let text = value === null ? "" : String(value);
  if (typeof value === "string" && /^[\s\uFEFF]*[=+@-]/.test(text))
    text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function quantitiesCSV(doc: Project) {
  const rows: (string | number | null)[][] = [
    [
      "Tipo",
      "Estancia",
      "Concepto",
      "Cantidad",
      "Unidad",
      "Precio unitario",
      "Total",
      "Referencia",
      "Fabricante",
    ],
  ];
  for (const r of roomQuantities(doc))
    for (const [label, value] of [
      ["Suelo bruto", r.floorGross],
      ["Suelo neto", r.floorNet],
      ["Paredes brutas · caras interiores", r.wallsGross],
      ["Paredes netas · caras interiores", r.wallsNet],
    ] as const)
      rows.push([
        "Superficie",
        r.name,
        label,
        Number(value.toFixed(4)),
        "m²",
        null,
        null,
        "",
        "",
      ]);
  for (const l of budgetLines(doc).lines)
    rows.push([
      "Pieza o partida",
      "",
      l.name,
      l.quantity,
      l.unit,
      l.price,
      l.total,
      l.sku,
      l.manufacturer,
    ]);
  return new TextEncoder().encode(
    "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n",
  );
}
