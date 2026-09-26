import { expect, it } from "vitest";
import { identity, type SceneNode } from "../packages/document";
import { filterTree } from "../packages/document/tree-filter";
const node = (
  id: string,
  name: string,
  parentId: string | null,
): SceneNode => ({
  id,
  name,
  parentId,
  matrix: identity(),
  visible: true,
  published: true,
  locked: false,
  materials: {},
  asset: "a".repeat(64),
  path: "0",
});
it("filtra sin perder la ruta a la selección ni modificar nodos", () => {
  const nodes = [
    node("room", "Salón", null),
    node("sofa", "Sofá", "room"),
    node("table", "Mesa", "room"),
    node("private", "Pared", "room"),
  ];
  const original = JSON.stringify(nodes);
  const index = filterTree(nodes, "SOFA", ["table"], new Set(["private"]));
  expect(index.matches).toBe(1);
  expect(index.children.get("room")?.map((n) => n.id)).toEqual([
    "sofa",
    "table",
  ]);
  expect(index.parents.has("room")).toBe(true);
  expect(JSON.stringify(nodes)).toBe(original);
});
it("sin consulta conserva orden y selección externa abre los antecesores", () => {
  const nodes = [
    node("root", "Importación", null),
    node("group", "Muebles", "root"),
    node("mesh", "Pieza", "group"),
  ];
  const index = filterTree(nodes, "", ["mesh"], new Set());
  expect(index.children.get("root")?.[0].id).toBe("group");
  expect([...index.parents]).toEqual(["group", "root"]);
});
