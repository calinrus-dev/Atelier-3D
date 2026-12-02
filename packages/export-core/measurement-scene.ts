import { Matrix4, Vector3 } from "three";
import type { Project } from "../document";
import { roomRoots } from "../document/organization";
import { dimensionCoordinates } from "../document/dimensions";

/** Quantities, quotes and drawings use the same transforms and active alternatives. */
export function measurementScene(doc: Project) {
  const { index: nodes, world } = dimensionCoordinates(doc.nodes);
  const visible = new Map(doc.nodes.map((n) => [n.id, n.visible]));
  const rooms = new Set(roomRoots(doc.nodes).map((n) => n.id));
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
  const shown = (id: string): boolean => {
    const n = nodes.get(id);
    return (
      !!n && visible.get(id) !== false && (!n.parentId || shown(n.parentId))
    );
  };
  const roomOf = (id: string) => {
    let node = nodes.get(id);
    while (node && !rooms.has(node.id))
      node = node.parentId ? nodes.get(node.parentId) : undefined;
    return node;
  };
  return { world, shown, roomOf };
}
export function areaScale(matrix: Matrix4, a: number, b: number) {
  return new Vector3()
    .setFromMatrixColumn(matrix, a)
    .cross(new Vector3().setFromMatrixColumn(matrix, b))
    .length();
}
