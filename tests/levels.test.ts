import { expect, it } from "vitest";
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  Vector3,
} from "three";
import {
  defaultRoom,
  newProject,
  validateProject,
  type Project,
} from "../packages/document";
import { assignLevel, ensureLevels } from "../packages/document/levels";
import {
  captureScenario,
  restoreScenario,
} from "../packages/document/scenarios";
import {
  architecturalSource,
  initializeRoom,
  configureRoom,
} from "../packages/scene-core/architecture";
import { importNodes, disposeSource } from "../packages/scene-core";
import { validateRoomPosition } from "../packages/scene-core/apartment";
import { roomGeometry } from "../packages/scene-core/room-geometry";
import { stairGeometry } from "../packages/scene-core/stairs";
import { floorAt, walkStep } from "../packages/viewer-runtime/walking";
const hash = "a".repeat(64);
function add(doc: Project) {
  const source = architecturalSource(),
    nodes = importNodes(source, hash),
    room = initializeRoom(nodes, { ...defaultRoom, width: 6, depth: 6 });
  doc.nodes.push(...nodes);
  doc.resources[hash] = { name: "room", bytes: 20 };
  disposeSource(source);
  return room;
}
function dispose(root: Group) {
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as MeshStandardMaterial).dispose();
    }
  });
}
it("levels preserve cameras and reject intersecting floors; scenarios restore their own levels", () => {
  const d = newProject(),
    a = add(d),
    b = add(d);
  b.matrix[12] = 8;
  ensureLevels(d);
  d.views = [
    {
      id: "camera",
      name: "Entrada",
      mode: "walk",
      published: true,
      roomId: b.id,
      camera: structuredClone(d.camera),
    },
  ];
  d.levels!.push({ id: "up", name: "Primera", elevation: 3 });
  const originalY = d.views[0].camera.position[1];
  assignLevel(d, [b.id], "up");
  expect(b.matrix[13]).toBe(3);
  expect(d.views[0].camera.position[1]).toBe(originalY + 3);
  b.matrix[12] = a.matrix[12];
  expect(() => validateRoomPosition(d, b)).not.toThrow();
  b.matrix[13] = 1;
  expect(() => validateRoomPosition(d, b)).toThrow();
  b.matrix[13] = 3;
  const scenario = captureScenario(d, "Dos plantas");
  assignLevel(d, [b.id], "level-0");
  b.matrix[12] = 8;
  d.levels = d.levels!.filter((l) => l.id !== "up");
  d.snapshots = [scenario];
  expect(() => validateProject(d)).not.toThrow();
  expect(restoreScenario(d, scenario).levels?.some((l) => l.id === "up")).toBe(
    true,
  );
});
it("slab cutouts remove actual triangles in floor and ceiling", () => {
  const d = newProject(),
    r = add(d);
  configureRoom(d.nodes, r.id, {
    ...r.roomConfig!,
    slabOpenings: [
      { id: "hole", x: -1, z: -1, width: 2, depth: 3, surface: "both" },
    ],
  });
  for (const role of ["floor", "ceiling"]) {
    const n = d.nodes.find(
        (n) => n.parentId === r.id && n.surfaceRole === role,
      )!,
      data = roomGeometry(r.roomConfig!, n),
      mesh = new Mesh(data.geometry, new MeshStandardMaterial());
    mesh.matrixAutoUpdate = false;
    mesh.matrix.fromArray(n.matrix);
    mesh.updateMatrixWorld(true);
    const ray = new Raycaster(new Vector3(0, 6, 0), new Vector3(0, -1, 0));
    expect(ray.intersectObject(mesh)).toHaveLength(0);
    ray.ray.origin.x = 2;
    ray.ray.origin.z = 0.1;
    expect(ray.intersectObject(mesh).length).toBeGreaterThan(0);
    data.geometry.dispose();
    (mesh.material as MeshStandardMaterial).dispose();
  }
  expect(() =>
    configureRoom(d.nodes, r.id, {
      ...r.roomConfig!,
      slabOpenings: [
        { id: "bad", x: 2.8, z: 0, width: 1, depth: 1, surface: "floor" },
      ],
    }),
  ).toThrow(/dentro/);
});
it("walking climbs and descends actual steps and stops below a low ceiling", () => {
  const root = new Group(),
    floor = new Mesh(new BoxGeometry(4, 0.1, 12), new MeshStandardMaterial());
  floor.position.set(0, -0.05, 2);
  floor.userData.surfaceRole = "floor";
  root.add(floor);
  const stairs = new Mesh(
    stairGeometry({ width: 1.2, height: 3, depth: 5.4, steps: 18 }),
    new MeshStandardMaterial(),
  );
  stairs.userData.surfaceRole = "stairs";
  root.add(stairs);
  root.updateMatrixWorld(true);
  const start = new Vector3(0, 1.65, -0.3);
  const top = walkStep(root, start, new Vector3(0, 0, 5.5), 0, 1.65);
  expect(top.y).toBeCloseTo(4.65, 5);
  expect(top.z).toBeCloseTo(5.2, 5);
  const bottom = walkStep(root, top, new Vector3(0, 0, -5.5), 3, 1.65);
  expect(bottom.y).toBeCloseTo(1.65, 5);
  expect(bottom.z).toBeCloseTo(-0.3, 5);
  const ceiling = new Mesh(
    new BoxGeometry(4, 0.15, 8),
    new MeshStandardMaterial(),
  );
  ceiling.position.set(0, 2.8, 2);
  ceiling.userData.surfaceRole = "ceiling";
  root.add(ceiling);
  root.updateMatrixWorld(true);
  const blocked = walkStep(root, start, new Vector3(0, 0, 5.5), 0, 1.65);
  expect(blocked.z).toBeLessThan(2);
  expect(blocked.y).toBeLessThan(2.8);
  expect(floorAt([stairs], new Vector3(0, 1.65, 4), 0)).toBeNull();
  dispose(root);
});
