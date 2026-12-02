import { Vector3 } from "three";
import { areaScale, measurementScene } from "./measurement-scene";
import type { Project } from "../document";
import type { ProposalReference } from "../document/client-choice";
import { roomArea, roomTiles } from "../document/spatial";
import { budgetLines } from "./budget";

export function roomQuantities(doc: Project, scene = measurementScene(doc)) {
  const { world, shown } = scene;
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
export function partitionQuantities(
  doc: Project,
  scene = measurementScene(doc),
) {
  return doc.nodes
    .filter((node) => node.surfaceRole === "wall" && scene.shown(node.id))
    .map((node) => {
      const matrix = scene.world(node.id);
      // Drawn partitions use a unit box; its world transform carries all dimensions.
      const corners = [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ].map(([x, z]) => new Vector3(x, -0.5, z).applyMatrix4(matrix));
      const owner = scene.roomOf(node.id);
      return {
        name: node.name,
        room: owner?.name ?? "",
        elevation: owner?.roomConfig
          ? scene.world(owner.id).elements[13]
          : new Vector3(0, -0.5, 0).applyMatrix4(matrix).y,
        area: Math.max(areaScale(matrix, 0, 1), areaScale(matrix, 2, 1)),
        corners,
      };
    });
}
export function quantitiesCSV(doc: Project, proposal?: ProposalReference) {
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
  for (const wall of partitionQuantities(doc))
    rows.push([
      "Tabique · una cara",
      wall.room,
      wall.name,
      Number(wall.area.toFixed(4)),
      "m²",
      null,
      null,
      "",
      "",
    ]);
  for (const l of budgetLines(doc).lines)
    rows.push([
      l.kind === "supply" ? "Suministro de acabado" : "Pieza o partida",
      l.roomName ?? "",
      l.name,
      l.quantity,
      l.unit,
      l.price,
      l.total,
      l.sku,
      l.manufacturer,
    ]);
  if (proposal) {
    rows[0].push("Proyecto", "Propuesta", "Estudio", "Revisión");
    if (rows.length === 1) rows.push(["Revisión de propuesta", "", "", null, "", null, null, "", ""]);
    for (const row of rows.slice(1))
      row.push(doc.name, proposal.label, proposal.studio, proposal.revision);
  }
  return new TextEncoder().encode(
    "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n",
  );
}
