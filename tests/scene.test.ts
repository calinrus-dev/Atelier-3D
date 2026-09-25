import { expect, it } from "vitest";
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from "three";
import {
  extractWorld,
  hasShear,
  importNodes,
  inspectGLB,
  buildScene,
  AssetCache,
  isolateScene,
} from "../packages/scene-core";
import { newProject } from "../packages/document";
import { orbitCamera } from "../packages/viewer-runtime/render";
it("salir de aislamiento recupera la escena sin revelar alternativas ocultas", () => {
  const scene = new Group(),
    room = new Group(),
    sofa = new Group(),
    hiddenAlternative = new Group(),
    floor = new Group();
  hiddenAlternative.visible = false;
  scene.add(room);
  room.add(sofa, hiddenAlternative, floor);
  const restore = isolateScene(scene, sofa);
  expect(room.visible && sofa.visible).toBe(true);
  expect(floor.visible).toBe(false);
  restore();
  expect(floor.visible).toBe(true);
  expect(hiddenAlternative.visible).toBe(false);
  const restoreFloor = isolateScene(scene, floor);
  expect(sofa.visible).toBe(false);
  restoreFloor();
  expect(sofa.visible).toBe(true);
  expect(hiddenAlternative.visible).toBe(false);
});
it("extracción conserva la matriz mundial incluso con cizallamiento", () => {
  const scene = new Group(),
    parent = new Group(),
    child = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  parent.scale.set(2, 1, 0.5);
  parent.rotation.y = 0.6;
  child.rotation.z = 0.7;
  child.position.set(1, 0.3, -2);
  child.userData.atelierId = "chair";
  scene.add(parent);
  parent.add(child);
  scene.updateMatrixWorld(true);
  const before = new Vector3(0.2, 0.5, -0.3).applyMatrix4(child.matrixWorld);
  const out = extractWorld(scene, new Set(["chair"]));
  const after = new Vector3(0.2, 0.5, -0.3).applyMatrix4(
    out.children[0].matrixWorld,
  );
  expect(before.distanceTo(after)).toBeLessThan(1e-10);
  expect(hasShear(child.matrixWorld)).toBe(true);
});
it("IDs no dependen del nombre visible", () => {
  const root = new Group();
  root.add(new Group(), new Group());
  root.children.forEach((n) => (n.name = "Silla"));
  const imported = importNodes(root, "a".repeat(64));
  expect(new Set(imported.map((n) => n.id)).size).toBe(3);
});
it("material de instancia independiente", async () => {
  const root = new Group(),
    material = new MeshStandardMaterial({ color: "#ffffff" });
  const a = new Mesh(new BoxGeometry(), material),
    b = new Mesh(a.geometry, material);
  root.add(a, b);
  a.userData.atelierPath = "0";
  b.userData.atelierPath = "1";
  const hash = "a".repeat(64);
  const cache = new AssetCache(async () => new ArrayBuffer(0));
  cache.get = async () => ({ root, warnings: [] });
  const doc = newProject();
  doc.resources[hash] = { name: "fixture", bytes: 0 };
  doc.nodes = importNodes(root, hash);
  doc.nodes[1].materials = { "0": { color: "#ff0000" } };
  const built = await buildScene(doc, cache);
  expect((built.map.get(doc.nodes[1].id) as Mesh).material).not.toBe(material);
  expect(
    (
      (built.map.get(doc.nodes[2].id) as Mesh).material as MeshStandardMaterial
    ).color.getHexString(),
  ).toBe("ffffff");
  expect(material.color.getHexString()).toBe("ffffff");
  built.dispose();
});
it("rechaza GLB corrupto y mantiene matrices", () => {
  expect(() => inspectGLB(new ArrayBuffer(20))).toThrow();
  expect(hasShear(new Matrix4())).toBe(false);
});
it("órbita determinista sin duplicar fin", () => {
  const camera = {
    position: [4, 3, 4] as [number, number, number],
    target: [0, 1, 0] as [number, number, number],
    fov: 38,
  };
  expect(orbitCamera(camera, 0, 150)).toEqual(camera);
  expect(orbitCamera(camera, 149, 150).position).not.toEqual(camera.position);
  expect(orbitCamera(camera, 75, 150).position[0]).toBeCloseTo(-4);
});
