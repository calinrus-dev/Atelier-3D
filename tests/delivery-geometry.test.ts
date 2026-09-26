import { expect, it } from "vitest";
import { Group, Mesh, MeshStandardMaterial, BoxGeometry } from "three";
import {
  newProject,
  defaultRoom,
  validateProject,
  identity,
} from "../packages/document";
import {
  architecturalSource,
  initializeRoom,
  configureRoom,
} from "../packages/scene-core/architecture";
import { importNodes, disposeSource } from "../packages/scene-core";
import { adjacentMatrix, connectRooms } from "../packages/scene-core/apartment";
import { editDocument } from "../apps/desktop/src/document-edit";
import {
  passageMap,
  openingCollisions,
} from "../packages/scene-core/accessibility-scan";
import { importedFloorPlan } from "../packages/scene-core/floor-plan";
import { defaultBehavior } from "../packages/document/behavior";
import { percentile } from "../packages/viewer-runtime/performance";
it("persists a single physical shared wall and opening, keeping identities after edits and roundtrip", () => {
  const doc = newProject(),
    hash = "a".repeat(64),
    source = architecturalSource();
  const aNodes = importNodes(source, hash),
    bNodes = importNodes(source, hash),
    a = initializeRoom(aNodes, defaultRoom),
    b = initializeRoom(bNodes, defaultRoom);
  doc.nodes = [...aNodes, ...bNodes];
  doc.resources[hash] = { name: "room", bytes: 1 };
  b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
  connectRooms(doc, a.id, b.id, 0.95);
  const valid = validateProject(doc),
    shared = valid.architecture!.walls.filter((w) => w.faces.length === 2);
  expect(shared).toHaveLength(1);
  expect(shared[0].openings).toHaveLength(1);
  const edited = editDocument(valid, (d) => {
    const n = d.nodes.find((n) => n.id === a.id)!;
    configureRoom(d.nodes, n.id, {
      ...n.roomConfig!,
      openings: n.roomConfig!.openings!.map((o) => ({ ...o, width: 0.9 })),
    });
  });
  const restored = validateProject(JSON.parse(JSON.stringify(edited)));
  const wall = restored.architecture!.walls.find((w) => w.id === shared[0].id)!;
  expect(wall.openings).toHaveLength(1);
  expect(wall.openings[0].width).toBeCloseTo(0.9);
  expect(
    valid.architecture!.walls.find((w) => w.id === wall.id)!.openings[0].width,
  ).toBeCloseTo(0.95);
  disposeSource(source);
});
it("volume scan finds disconnected floor regions; imported plan uses only the top surface", async () => {
  const root = new Group(),
    floor = new Mesh(new BoxGeometry(3, 0.1, 2), new MeshStandardMaterial()),
    wall = new Mesh(new BoxGeometry(0.1, 2.5, 2), new MeshStandardMaterial());
  floor.position.y = -0.05;
  floor.userData.surfaceRole = "floor";
  wall.position.y = 1.25;
  root.add(floor, wall);
  const result = await passageMap(root, 0, 0.6, new AbortController().signal);
  expect(result.regions).toBe(2);
  expect(result.freeArea).toBeGreaterThan(0.5);
  const map = importedFloorPlan(root, new Set());
  expect(map).toHaveLength(1);
  expect(map[0].points[0].y).toBeCloseTo(0);
  expect(map[0].patches).toHaveLength(2);
  const cancel = new AbortController();
  cancel.abort();
  await expect(passageMap(root, 0, 0.6, cancel.signal)).rejects.toThrow();
  disposeSource(root);
});
it("sweep detects a drawer obstruction without changing live object matrices", async () => {
  const doc = newProject(),
    root = new Group(),
    moving = new Mesh(
      new BoxGeometry(0.4, 0.4, 0.4),
      new MeshStandardMaterial(),
    ),
    block = new Mesh(
      new BoxGeometry(0.3, 0.6, 0.6),
      new MeshStandardMaterial(),
    );
  moving.userData.atelierId = "drawer";
  block.userData.atelierId = "obstacle";
  block.position.x = 0.8;
  root.add(moving, block);
  doc.nodes = [
    {
      id: "drawer",
      parentId: null,
      name: "Cajón",
      asset: "a".repeat(64),
      path: "0",
      matrix: identity(),
      visible: true,
      published: true,
      locked: false,
      materials: {},
      behavior: { ...defaultBehavior, kind: "slide", axis: "x", amount: 1 },
    },
  ];
  root.updateMatrixWorld(true);
  const before = moving.matrixWorld.toArray();
  const hits = await openingCollisions(doc, root, new AbortController().signal);
  expect(hits).toHaveLength(1);
  expect(hits[0].fraction).toBeGreaterThan(0.4);
  expect(hits[0].fraction).toBeLessThan(0.5);
  expect(moving.matrixWorld.toArray()).toEqual(before);
  disposeSource(root);
});
it("frame metrics use actual percentiles and represent absent GPU timing explicitly", () => {
  expect(percentile([], 0.95)).toBeNull();
  expect(percentile([1, 2, 3, 4, 50], 0.95)).toBe(50);
  expect(percentile([4, 1, 3, 2], 0.5)).toBe(2);
});
