import { describe, it, expect } from "vitest";
import { BoxGeometry, Mesh, MeshStandardMaterial, Group, Vector3 } from "three";
import { capsuleClear } from "../packages/scene-core/spatial-index";
import { floorMeshes, walkStep } from "../packages/viewer-runtime/walking";
describe("imported buildings", () => {
  it("walks inside a closed architectural shell, detects its floor and stops at its walls", () => {
    const root = new Group(),
      shell = new Mesh(new BoxGeometry(6, 3, 6), new MeshStandardMaterial());
    shell.position.y = 1.5;
    root.add(shell);
    root.userData.collisionMode = "surface";
    root.userData.walkable = true;
    root.updateMatrixWorld(true);
    expect(capsuleClear(root, new Vector3(0, 1.65, 0), 0, 1.65)).toBe(true);
    expect(floorMeshes(root)).toHaveLength(1);
    const end = walkStep(
      root,
      new Vector3(0, 1.65, 0),
      new Vector3(5, 0, 0),
      0,
      1.65,
    );
    expect(end.x).toBeGreaterThan(2.5);
    expect(end.x).toBeLessThan(2.83);
    shell.userData.collisionMode = "solid";
    expect(capsuleClear(root, new Vector3(0, 1.65, 0), 0, 1.65)).toBe(false);
  });
});
