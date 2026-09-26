import { t as uiText } from "../i18n";
import { Matrix4, Vector3 } from "three";
import type { Project } from "../document";
import { roomArea, roomTiles } from "../document/spatial";
import { defaultBudget } from "../document/commercial";
export interface BudgetLine {
  name: string;
  sku: string;
  manufacturer: string;
  quantity: number;
  unit: string;
  price: number | null;
  total: number | null;
}
export function budgetLines(doc: Project) {
  const settings = doc.budget ?? defaultBudget,
    lines: BudgetLine[] = [];
  let floor = 0,
    walls = 0,
    unpriced = 0;
  const nodes = new Map(doc.nodes.map((n) => [n.id, n])),
    matrices = new Map<string, Matrix4>(),
    visible = new Map(doc.nodes.map((n) => [n.id, n.visible]));
  for (const option of doc.options) {
    const v = option.values.find(
      (v) => v.id === (doc.selections[option.id] ?? option.initial),
    );
    if (!v) continue;
    if (option.kind === "visibility")
      visible.set(option.nodeId, v.visible ?? true);
    if (option.kind === "model") {
      for (const id of v.hideNodes ?? []) visible.set(id, false);
      for (const id of v.showNodes ?? []) visible.set(id, true);
    }
  }
  const shown = (id: string): boolean => {
    const n = nodes.get(id);
    return (
      !!n && visible.get(id) !== false && (!n.parentId || shown(n.parentId))
    );
  };
  const world = (id: string): Matrix4 => {
    const cached = matrices.get(id);
    if (cached) return cached;
    const n = nodes.get(id)!;
    const m = new Matrix4().fromArray(n.matrix);
    if (n.parentId) m.premultiply(world(n.parentId));
    matrices.set(id, m);
    return m;
  };
  const areaScale = (m: Matrix4, a: number, b: number) =>
    new Vector3()
      .setFromMatrixColumn(m, a)
      .cross(new Vector3().setFromMatrixColumn(m, b))
      .length();
  for (const n of doc.nodes) {
    if (!shown(n.id)) continue;
    if (n.roomConfig) {
      const r = n.roomConfig,
        m = world(n.id);
      floor += roomArea(r) * areaScale(m, 0, 2);
      for (const edge of roomTiles(r).edges) {
        const surface = doc.nodes.find(
          (s) => s.parentId === n.id && s.surfaceRole === edge.side,
        );
        if (!surface || !shown(surface.id)) continue;
        walls +=
          edge.length * r.height * areaScale(m, edge.horizontal ? 0 : 2, 1);
      }
    } else if (n.surfaceRole === "wall") {
      const m = world(n.id);
      walls += Math.max(areaScale(m, 0, 1), areaScale(m, 2, 1));
    }
    const c = n.commercial ?? (n.catalogId ? { sku: n.catalogId } : undefined);
    if (!c || c.include === false) continue;
    const price = c.unitPrice ?? null;
    if (price === null) unpriced++;
    lines.push({
      name: n.name,
      sku: c.sku ?? "",
      manufacturer: c.manufacturer ?? "",
      quantity: 1,
      unit: "ud",
      price,
      total: price,
    });
  }
  if (settings.floorRate > 0)
    lines.push({
      name: uiText("Suelo · superficie de estancias"),
      sku: "",
      manufacturer: "",
      quantity: floor,
      unit: "m²",
      price: settings.floorRate,
      total: Math.round(floor * settings.floorRate * 100) / 100,
    });
  if (settings.wallRate > 0)
    lines.push({
      name: uiText("Paredes · estimación bruta"),
      sku: "",
      manufacturer: "",
      quantity: walls,
      unit: "m²",
      price: settings.wallRate,
      total: Math.round(walls * settings.wallRate * 100) / 100,
    });
  const subtotal =
      Math.round(lines.reduce((sum, l) => sum + (l.total ?? 0), 0) * 100) / 100,
    tax = Math.round(subtotal * settings.tax) / 100;
  return {
    lines,
    floor,
    walls,
    unpriced,
    subtotal,
    tax,
    total: Math.round((subtotal + tax) * 100) / 100,
    settings,
  };
}
