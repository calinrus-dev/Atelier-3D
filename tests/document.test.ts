import { describe, expect, it } from "vitest";
import {
  newProject,
  validateProject,
  parseMeasure,
  frameCount,
  libraryVisible,
  publishedNodes,
  type SceneNode,
  identity,
} from "../packages/document";
const hash = "a".repeat(64);
function node(id: string, parentId: string | null = null): SceneNode {
  return {
    id,
    parentId,
    name: "Duplicado",
    asset: hash,
    path: "",
    matrix: identity(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
  };
}
describe("documentos y referencias", () => {
  it("permite nombres repetidos con identidades distintas", () => {
    const d = newProject();
    d.resources[hash] = { name: "scene", bytes: 20 };
    d.nodes = [node("a"), node("b")];
    expect(validateProject(JSON.parse(JSON.stringify(d))).nodes).toHaveLength(
      2,
    );
  });
  it("rechaza ciclos, matrices singulares y referencias ausentes", () => {
    const d = newProject();
    d.resources[hash] = { name: "scene", bytes: 20 };
    d.nodes = [node("a", "b"), node("b", "a")];
    expect(() => validateProject(d)).toThrow();
    d.nodes = [node("a")];
    d.nodes[0].matrix[0] = 0;
    expect(() => validateProject(d)).toThrow();
    d.nodes = [node("a")];
    d.resources = {};
    expect(() => validateProject(d)).toThrow();
  });
  it("retira subárbol privado pero conserva alternativas invisibles publicables", () => {
    const d = newProject();
    d.nodes = [
      { ...node("a"), published: false },
      node("b", "a"),
      { ...node("c"), visible: false },
    ];
    expect(publishedNodes(d).map((n) => n.id)).toEqual(["c"]);
  });
  it("separa los tres alcances", () => {
    expect(libraryVisible({ kind: "all-projects" }, "p")).toBe(true);
    expect(
      libraryVisible({ kind: "single-project", projectId: "p" }, "x"),
    ).toBe(false);
    expect(
      libraryVisible(
        { kind: "selected-projects", projectIds: ["p", "q"] },
        "q",
      ),
    ).toBe(true);
  });
  it("interpreta coma y unidades sin cambiar escala", () => {
    expect(parseMeasure("2,20 m")).toBe(2.2);
    expect(parseMeasure("220 cm")).toBe(2.2);
    expect(parseMeasure("2200 mm")).toBe(2.2);
    expect(() => parseMeasure("abc")).toThrow();
  });
  it("no añade fotograma final duplicado", () => {
    expect(frameCount(5, 30)).toBe(150);
    expect(frameCount(1.01, 24)).toBe(24);
    expect(() => frameCount(0, 30)).toThrow();
  });
});
