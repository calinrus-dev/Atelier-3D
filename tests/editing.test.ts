import { beforeEach, expect, it } from "vitest";
import { Group, Matrix4, Vector3 } from "three";
import { identity, newProject, parseMeasure } from "../packages/document";
import {
  removeNodes,
  selectionRoots,
  transformLocked,
} from "../packages/document/selection";
import { TransformSession } from "../packages/scene-core/transform";
import { useEditor } from "../apps/desktop/src/store";
import { SaveQueue } from "../apps/desktop/src/save-queue";

function fixture() {
  const doc = newProject();
  const hash = "a".repeat(64);
  doc.resources[hash] = { name: "fixture.glb", bytes: 20 };
  doc.nodes = [
    ["room", null],
    ["chair", "room"],
    ["seat", "chair"],
    ["table", "room"],
  ].map(([id, parentId]) => ({
    id: id!,
    parentId,
    name: id!,
    matrix: identity(),
    asset: hash,
    path: "",
    visible: true,
    locked: false,
    published: true,
    materials: {},
  }));
  return doc;
}
beforeEach(() => useEditor.getState().open(fixture()));
it("selección aditiva, primaria y ancestros sin doble transformación", () => {
  const state = useEditor.getState();
  state.select("chair");
  state.select("seat", true);
  state.select("table", true);
  expect(
    selectionRoots(
      useEditor.getState().document!.nodes,
      useEditor.getState().selection,
    ).map((n) => n.id),
  ).toEqual(["chair", "table"]);
  state.select("table", true);
  expect(useEditor.getState().selected).toBe("seat");
  state.select(null);
  expect(useEditor.getState().selection).toEqual([]);
});
it("el bloqueo de un grupo también protege los descendientes", () => {
  const doc = fixture();
  doc.nodes[1].locked = true;
  expect(transformLocked(doc.nodes, "seat")).toBe(true);
  expect(transformLocked(doc.nodes, "table")).toBe(false);
});
it("quitar varios subárboles es un solo paso reversible y limpia variantes", () => {
  const doc = fixture();
  doc.options = [
    {
      id: "model",
      label: "Modelo",
      nodeId: "chair",
      slot: 0,
      kind: "model",
      published: true,
      initial: "a",
      values: [
        { id: "a", label: "A", showNodes: ["chair"], hideNodes: ["table"] },
        { id: "b", label: "B", showNodes: ["table"], hideNodes: ["chair"] },
      ],
    },
  ];
  doc.selections = { model: "a" };
  useEditor.getState().open(doc);
  useEditor
    .getState()
    .commit((d) => removeNodes(d, ["chair", "seat", "table"]));
  expect(useEditor.getState().document!.nodes.map((n) => n.id)).toEqual([
    "room",
  ]);
  expect(useEditor.getState().document!.options).toEqual([]);
  expect(useEditor.getState().document!.selections).toEqual({});
  useEditor.getState().undo();
  expect(useEditor.getState().document).toEqual(doc);
  useEditor.getState().redo();
  expect(useEditor.getState().document!.nodes).toHaveLength(1);
});
it("un clic sin movimiento no crea historial ni marca cambios", () => {
  const before = useEditor.getState().document;
  useEditor.getState().commit((d) => {
    d.nodes[0].matrix = [...d.nodes[0].matrix];
  });
  expect(useEditor.getState().past).toHaveLength(0);
  expect(useEditor.getState().document).toBe(before);
  expect(parseMeasure("220 CM")).toBe(2.2);
});
it("el conjunto mantiene matrices bajo padres rotados y escalados; Escape restaura exactamente", () => {
  const world = new Group(),
    pa = new Group(),
    pb = new Group(),
    a = new Group(),
    b = new Group();
  pa.rotation.y = 0.6;
  pa.scale.set(2, 1, 0.7);
  pb.rotation.z = 0.4;
  pb.position.set(-2, 0.3, 1);
  a.position.set(0.3, 0.8, 1);
  a.rotation.x = 0.2;
  b.position.set(1, 0, -0.7);
  a.userData.atelierId = "a";
  b.userData.atelierId = "b";
  world.add(pa, pb);
  pa.add(a);
  pb.add(b);
  world.updateMatrixWorld(true);
  const localA = a.matrix.toArray(),
    localB = b.matrix.toArray();
  const point = new Vector3(0.2, 0.1, 0.4),
    before = [
      point.clone().applyMatrix4(a.matrixWorld),
      point.clone().applyMatrix4(b.matrixWorld),
    ];
  const pivot = new Matrix4().makeTranslation(1, 0.5, 1);
  const session = new TransformSession([a, b], pivot);
  const changed = new Matrix4()
    .makeTranslation(1, 0.5, 1)
    .multiply(new Matrix4().makeRotationY(0.7))
    .multiply(new Matrix4().makeScale(1.4, 1.4, 1.4));
  const delta = changed.clone().multiply(pivot.clone().invert());
  session.preview(changed);
  session.preview(changed);
  for (const [i, o] of [a, b].entries())
    expect(
      point
        .clone()
        .applyMatrix4(o.matrixWorld)
        .distanceTo(before[i].clone().applyMatrix4(delta)),
    ).toBeLessThan(1e-10);
  expect(Object.keys(session.result())).toEqual(["a", "b"]);
  expect(session.preview(new Matrix4().makeScale(0, 0, 0))).toBe(false);
  session.restore();
  expect(a.matrix.toArray()).toEqual(localA);
  expect(b.matrix.toArray()).toEqual(localB);
});
it("los guardados terminan por orden y un error no atasca los siguientes", async () => {
  const queue = new SaveQueue();
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const a = queue.enqueue(async () => {
    calls.push("A documento");
    await gate;
    calls.push("A miniatura");
  });
  const b = queue.enqueue(async () => {
    calls.push("B documento");
  });
  await Promise.resolve();
  expect(calls).toEqual(["A documento"]);
  release();
  await Promise.all([a, b]);
  expect(calls).toEqual(["A documento", "A miniatura", "B documento"]);
  await expect(
    queue.enqueue(async () => {
      throw Error("Disco no disponible");
    }),
  ).rejects.toThrow("Disco");
  await expect(queue.enqueue(async () => 42)).resolves.toBe(42);
});
