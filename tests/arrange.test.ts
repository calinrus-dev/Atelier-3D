import { expect, it } from "vitest";
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from "three";
import { newProject, identity, defaultRoom } from "../packages/document";
import { duplicateNodes } from "../packages/document/selection";
import {
  alignObjects,
  distributeObjects,
  worldShift,
} from "../packages/scene-core/arrange";
import { validatePlacement } from "../packages/scene-core/constraints";
function fixture() {
  const doc = newProject(),
    hash = "a".repeat(64),
    group = new Group(),
    map = new Map();
  doc.resources[hash] = { name: "fixture", bytes: 20 };
  doc.nodes.push({
    id: "room",
    name: "Room",
    parentId: null,
    asset: hash,
    path: "",
    matrix: identity(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
    roomConfig: { ...defaultRoom, width: 12, depth: 10 },
  });
  map.set("room", group);
  group.userData.atelierId = "room";
  const a = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()),
    b = a.clone(),
    c = a.clone();
  for (const [i, o] of [a, b, c].entries()) {
    const id = "piece" + i;
    o.position.set(i * 3, 0.5, i * 0.5);
    o.userData.atelierId = id;
    group.add(o);
    map.set(id, o);
    o.updateMatrix();
    doc.nodes.push({
      id,
      name: id,
      parentId: "room",
      asset: hash,
      path: "",
      matrix: o.matrix.toArray(),
      visible: true,
      published: true,
      locked: false,
      materials: {},
      catalogId: id,
    });
  }
  group.updateMatrixWorld(true);
  return { doc, map, group, objects: [a, b, c] };
}
it("alignment uses world coordinates and distribution preserves end pieces", () => {
  const { objects, group } = fixture();
  group.rotation.y = 0.4;
  group.updateMatrixWorld(true);
  const before = objects[0].getWorldPosition(new Vector3());
  const moved = worldShift(objects[0], new Vector3(2, 0, 0));
  objects[0].matrix.fromArray(moved);
  objects[0].matrixAutoUpdate = false;
  group.updateMatrixWorld(true);
  expect(
    objects[0]
      .getWorldPosition(new Vector3())
      .sub(before)
      .distanceTo(new Vector3(2, 0, 0)),
  ).toBeLessThan(1e-8);
  const aligned = alignObjects(objects, "piece2", "y", "min");
  expect(Object.keys(aligned)).toEqual(["piece0", "piece1"]);
  const distributed = distributeObjects(objects, "x");
  expect(Object.keys(distributed)).toHaveLength(1);
});
it("multi-selection collision checks compare the new positions with each other", () => {
  const { doc, map, objects } = fixture();
  const matrices = Object.fromEntries(
    objects
      .slice(0, 2)
      .map((o) => [
        o.userData.atelierId,
        new Matrix4().makeTranslation(1, 0.5, 0).toArray(),
      ]),
  );
  expect(() => validatePlacement(doc, map, matrices, true)).toThrow(
    /solapan entre sí/,
  );
});
it("repetition remaps model alternatives without referring back to copied originals", () => {
  const { doc } = fixture();
  doc.options = [
    {
      id: "alt",
      label: "Alternativa",
      nodeId: "piece0",
      kind: "model",
      slot: 0,
      initial: "a",
      published: true,
      values: [
        { id: "a", label: "A", showNodes: ["piece0"], hideNodes: ["piece1"] },
        { id: "b", label: "B", showNodes: ["piece1"], hideNodes: ["piece0"] },
      ],
    },
  ];
  doc.selections.alt = "b";
  const roots = duplicateNodes(doc, ["piece0", "piece1"]);
  const option = doc.options[1];
  expect(option.nodeId).toBe(roots[0]);
  expect(option.values[0].hideNodes).toEqual([roots[1]]);
  expect(doc.selections[option.id]).toBe("b");
});
