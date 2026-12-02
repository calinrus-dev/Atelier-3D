import { describe, it, expect } from "vitest";
import { Box3, Matrix4, Vector3 } from "three";
import { defaultRoom } from "../packages/document";
import { importNodes, disposeSource } from "../packages/scene-core";
import {
  architecturalSource,
  initializeRoom,
  configureRoom,
  wallMatrix,
} from "../packages/scene-core/architecture";
import {
  architectureIds,
  containingRoom,
  furnitureSelection,
  roomRoots,
} from "../packages/document/organization";

function fixture() {
  const source = architecturalSource();
  const nodes = importNodes(source, "a".repeat(64));
  const room = initializeRoom(nodes, defaultRoom);
  disposeSource(source);
  return { nodes, room };
}
describe("estancias y organización", () => {
  it("mantiene dimensiones interiores, suelo a cero y altura libre", () => {
    const { nodes } = fixture();
    const box = (role: string) =>
      new Box3(
        new Vector3(-0.5, -0.5, -0.5),
        new Vector3(0.5, 0.5, 0.5),
      ).applyMatrix4(
        new Matrix4().fromArray(
          nodes.find((n) => n.surfaceRole === role)!.matrix,
        ),
      );
    expect(box("floor").max.y).toBeCloseTo(0);
    expect(box("ceiling").min.y).toBeCloseTo(2.7);
    expect(box("east").min.x - box("west").max.x).toBeCloseTo(5);
    expect(box("south").min.z - box("north").max.z).toBeCloseTo(4);
  });
  it("redimensiona cerramientos sin escalar muebles ni perder materiales/identidades", () => {
    const { nodes, room } = fixture(),
      floor = nodes.find((n) => n.surfaceRole === "floor")!;
    floor.materials[0] = {
      surface: "terrazzo",
      color: "#abcdef",
      tileSize: 0.6,
    };
    const furniture = {
      ...structuredClone(room),
      id: "furniture",
      roomConfig: undefined,
      catalogId: "sofa",
      parentId: room.id,
      matrix: new Matrix4().makeTranslation(1, 0, 1).toArray(),
    };
    nodes.push(furniture);
    const ids = nodes.map((n) => n.id),
      matrix = [...furniture.matrix];
    configureRoom(nodes, room.id, {
      ...defaultRoom,
      width: 7,
      height: 3.1,
      ceiling: false,
    });
    expect(nodes.map((n) => n.id)).toEqual(ids);
    expect(furniture.matrix).toEqual(matrix);
    expect(floor.materials[0].surface).toBe("terrazzo");
    expect(nodes.find((n) => n.surfaceRole === "ceiling")?.visible).toBe(false);
    expect(architectureIds(nodes).has(furniture.id)).toBe(false);
    expect(architectureIds(nodes).has(floor.id)).toBe(true);
    expect(roomRoots(nodes).map((n) => n.id)).toEqual([room.id]);
    expect(containingRoom(nodes, furniture.id)?.id).toBe(room.id);
    nodes.push({
      ...structuredClone(furniture),
      id: "piece",
      parentId: furniture.id,
      catalogId: undefined,
    });
    expect(furnitureSelection(nodes, "piece")).toBe(furniture.id);
  });
  it("crea una pared diagonal entre los puntos elegidos y rechaza longitud inválida", () => {
    const a = new Vector3(1, 0, 2),
      b = new Vector3(4, 0, 6),
      m = wallMatrix(a, b, 2.8, 0.15);
    expect(
      new Vector3(-0.5, -0.5, 0).applyMatrix4(m).distanceTo(a),
    ).toBeLessThan(1e-6);
    expect(
      new Vector3(0.5, -0.5, 0).applyMatrix4(m).distanceTo(b),
    ).toBeLessThan(1e-6);
    expect(() => wallMatrix(a, a, 2.8, 0.15)).toThrow();
  });
  it("coloca la base de un tabique dibujado en la cota elegida", () => {
    const matrix = wallMatrix(
      new Vector3(1, 3.2, 0),
      new Vector3(4, 3.2, 0),
      2.5,
      0.1,
    );
    expect(new Vector3(0, -0.5, 0).applyMatrix4(matrix).y).toBeCloseTo(3.2);
  });
});
