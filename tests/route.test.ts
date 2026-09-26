import { expect, it } from "vitest";
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { connectWalkPoints } from "../packages/viewer-runtime/route";
import { validateTour, tourCamera } from "../packages/viewer-runtime/tour";
import type { CameraState } from "../packages/document";
const camera = (x: number, z: number): CameraState => ({
  position: [x, 1.65, z],
  target: [x, 1.65, z - 1],
  fov: 65,
});
it("finds a capsule-wide route around a wall and rejects disconnected floor islands", async () => {
  const root = new Group(),
    material = new MeshStandardMaterial();
  const floor = new Mesh(new BoxGeometry(6, 0.1, 6), material);
  floor.position.y = -0.05;
  floor.userData.surfaceRole = "floor";
  root.add(floor);
  const wall = new Mesh(new BoxGeometry(0.15, 2.7, 4), material);
  wall.position.y = 1.35;
  root.add(wall);
  root.updateMatrixWorld(true);
  const points = [camera(-1, 0), camera(1, 0)];
  expect(() => validateTour(root, points)).toThrow();
  const route = await connectWalkPoints(
    root,
    points,
    1.65,
    new AbortController().signal,
  );
  expect(route.length).toBeGreaterThan(2);
  expect(route.length).toBeLessThan(20);
  expect(() => validateTour(root, route)).not.toThrow();
  expect(route.some((p) => Math.abs(p.position[2]) > 2)).toBe(true);
  const abort = new AbortController();
  abort.abort();
  await expect(
    connectWalkPoints(root, points, 1.65, abort.signal),
  ).rejects.toThrow();
  floor.scale.z = 0.4;
  root.updateMatrixWorld(true);
  await expect(
    connectWalkPoints(root, points, 1.65, new AbortController().signal),
  ).rejects.toThrow(/No hay paso/);
  root.traverse((o) => {
    if (o instanceof Mesh) o.geometry.dispose();
  });
  material.dispose();
});

it("connects different elevations through steps rather than an unsupported jump", async () => {
  const { stairGeometry } = await import("../packages/scene-core/stairs");
  const root = new Group(),
    material = new MeshStandardMaterial();
  const ground = new Mesh(new BoxGeometry(6, 0.1, 12), material);
  ground.position.set(0, -0.05, 2);
  ground.userData.surfaceRole = "floor";
  root.add(ground);
  const landing = new Mesh(new BoxGeometry(6, 0.12, 2), material);
  landing.position.set(0, 2.94, 6.3);
  landing.userData.surfaceRole = "floor";
  root.add(landing);
  const stair = new Mesh(
    stairGeometry({ width: 1.2, height: 3, depth: 5.4, steps: 18 }),
    material,
  );
  stair.userData.surfaceRole = "stairs";
  root.add(stair);
  root.updateMatrixWorld(true);
  const a = camera(-1.6, -0.5),
    b = {
      ...camera(1.5, 6),
      position: [1.5, 4.65, 6] as [number, number, number],
      target: [1.5, 4.65, 7] as [number, number, number],
    };
  const route = await connectWalkPoints(
    root,
    [a, b],
    1.65,
    new AbortController().signal,
  );
  expect(route.length).toBeGreaterThan(2);
  expect(() => validateTour(root, route)).not.toThrow();
  expect(
    Array.from({ length: 51 }, (_, i) => tourCamera(route, i / 50)).some(
      (p) =>
        p.position[1] > 2 &&
        p.position[1] < 4.5 &&
        Math.abs(p.position[0]) < 0.8,
    ),
  ).toBe(true);
  root.remove(stair);
  root.updateMatrixWorld(true);
  await expect(
    connectWalkPoints(root, [a, b], 1.65, new AbortController().signal),
  ).rejects.toThrow(/No hay paso/);
  root.traverse((o) => {
    if (o instanceof Mesh) o.geometry.dispose();
  });
  stair.geometry.dispose();
  material.dispose();
});
