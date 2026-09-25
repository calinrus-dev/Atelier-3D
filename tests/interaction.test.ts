import { describe, it, expect } from "vitest";
import { Group, Mesh, BoxGeometry, Matrix4, Vector3 } from "three";
import {
  newProject,
  defaultRoom,
  identity,
  type SceneNode,
} from "../packages/document";
import { validatePlacement } from "../packages/scene-core/constraints";
import { pickSceneNode } from "../packages/viewer-runtime/picking";
function fixture() {
  const doc = newProject(),
    root = new Group();
  root.userData.atelierId = "room";
  const node = (id: string, x = 0, z = 0): SceneNode => ({
    id,
    name: id,
    parentId: "room",
    asset: "a".repeat(64),
    path: "",
    matrix: new Matrix4().makeTranslation(x, 0.5, z).toArray(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
  });
  doc.nodes = [
    {
      ...node("room"),
      parentId: null,
      matrix: identity(),
      roomConfig: defaultRoom,
    },
    { ...node("wall", 0, -2), surfaceRole: "north" },
    { ...node("chair", 0, 0), catalogId: "chair" },
    { ...node("table", 1.5, 0), catalogId: "table" },
  ];
  const map = new Map<string, import("three").Object3D>([["room", root]]);
  for (const n of doc.nodes.slice(1)) {
    const m = new Mesh(new BoxGeometry(1, 1, 1));
    m.userData.atelierId = n.id;
    m.matrix.fromArray(n.matrix);
    m.matrixAutoUpdate = false;
    root.add(m);
    map.set(n.id, m);
  }
  root.updateMatrixWorld(true);
  return { doc, root, map };
}
describe("selección y límites", () => {
  it("selecciona muebles a través del cerramiento exterior y superficies desde dentro", () => {
    const { doc, map } = fixture(),
      hits = [{ object: map.get("wall")! }, { object: map.get("chair")! }];
    expect(pickSceneNode(hits, new Vector3(0, 5, 8), doc, map)).toBe("chair");
    expect(pickSceneNode(hits, new Vector3(0, 1.65, 0), doc, map)).toBe("wall");
    map.get("wall")!.visible = false;
    expect(pickSceneNode(hits, new Vector3(0, 1.65, 0), doc, map)).toBe(
      "chair",
    );
    map.get("room")!.visible = false;
    expect(pickSceneNode(hits, new Vector3(0, 1.65, 0), doc, map)).toBeNull();
  });
  it("rechaza salir de estancia y solapar, conserva matrices y permite movimiento libre de conflicto", () => {
    const { doc, map } = fixture(),
      old = map.get("chair")!.matrix.toArray();
    expect(() =>
      validatePlacement(doc, map, {
        chair: new Matrix4().makeTranslation(4, 0.5, 0).toArray(),
      }),
    ).toThrow(/estancia/);
    expect(() =>
      validatePlacement(doc, map, {
        chair: new Matrix4().makeTranslation(1, 0.5, 0).toArray(),
      }),
    ).toThrow(/solapa/);
    expect(() =>
      validatePlacement(doc, map, {
        chair: new Matrix4().makeTranslation(0, 0.5, 1).toArray(),
      }),
    ).not.toThrow();
    expect(map.get("chair")!.matrix.toArray()).toEqual(old);
  });
  it("restaura un preview de gizmo incluso si su propuesta es rechazada", () => {
    const { doc, map } = fixture(),
      m = new Matrix4().makeTranslation(4, 0.5, 0);
    map.get("chair")!.matrix.copy(m);
    map.get("chair")!.updateMatrixWorld(true);
    expect(() => validatePlacement(doc, map, { chair: m.toArray() })).toThrow();
    expect(map.get("chair")!.matrix.toArray()).toEqual(m.toArray());
  });
  it("mide los límites en los ejes de una estancia trasladada y girada", () => {
    const { doc, root, map } = fixture();
    root.matrixAutoUpdate = false;
    root.matrix.makeRotationY(Math.PI / 4).setPosition(8, 0, -3);
    doc.nodes[0].matrix = root.matrix.toArray();
    root.updateMatrixWorld(true);
    // The chair touches the east wall and remains clear of the table.
    // Inverse-transforming its world AABB would falsely enlarge it here.
    expect(() =>
      validatePlacement(doc, map, {
        chair: new Matrix4().makeTranslation(2, 0.5, 1.5).toArray(),
      }),
    ).not.toThrow();
    expect(() =>
      validatePlacement(doc, map, {
        chair: new Matrix4().makeTranslation(2.1, 0.5, 1.5).toArray(),
      }),
    ).toThrow(/estancia/);
  });
});
