import { expect, it } from "vitest";
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { newProject, validateProject } from "../packages/document";
import { APP_VERSION } from "../packages/document/version";
import { floorCamera } from "../packages/viewer-runtime/PlanNavigator";
import type { BuiltScene } from "../packages/viewer-runtime/Viewport";
it("migrates v1 to v3 in memory without changing source and keeps full named camera", () => {
  const original = {
    ...newProject(),
    version: 1,
    writerVersion: undefined,
    requires: undefined,
  };
  const migrated = validateProject(original);
  expect(migrated).toMatchObject({ version: 3, requires: [] });
  expect(migrated.writerVersion).toBe(APP_VERSION);
  expect(original.version).toBe(1);
  migrated.views = [
    {
      id: "view",
      name: "Planta",
      mode: "plan",
      published: true,
      camera: {
        ...migrated.camera,
        projection: "orthographic",
        verticalSpan: 8,
      },
    },
  ];
  expect(validateProject(JSON.parse(JSON.stringify(migrated))).views).toEqual(
    migrated.views,
  );
  expect(() => validateProject({ ...original, version: 3 })).toThrow();
  expect(() =>
    validateProject({
      ...migrated,
      views: [...migrated.views!, ...migrated.views!],
    }),
  ).toThrow();
});
it("map only lands on physical free floors and preserves metre scale", () => {
  const group = new Group(),
    floor = new Mesh(new BoxGeometry(5, 0.1, 5), new MeshStandardMaterial());
  floor.position.y = 3;
  floor.userData.surfaceRole = "floor";
  group.add(floor);
  const block = new Mesh(new BoxGeometry(1, 2, 1), new MeshStandardMaterial());
  block.position.y = 4;
  group.add(block);
  group.updateMatrixWorld(true);
  const built = { group } as BuiltScene,
    camera = newProject().camera;
  const next = floorCamera(built, 1.5, 1.5, 3, 1.65, camera);
  expect(next.floor).toBeCloseTo(3.05);
  expect(next.camera.position[1]).toBeCloseTo(4.7);
  expect(() => floorCamera(built, 0, 0, 3, 1.65, camera)).toThrow(
    /espacio libre/,
  );
  expect(() => floorCamera(built, 10, 0, 3, 1.65, camera)).toThrow(/suelo/);
  floor.userData.referenceImage = true;
  expect(() => floorCamera(built, 1.5, 1.5, 3, 1.65, camera)).toThrow(/suelo/);
  group.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as MeshStandardMaterial).dispose();
    }
  });
});
