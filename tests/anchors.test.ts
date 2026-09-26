import { expect, it } from "vitest";
import {
  Group,
  Matrix4,
  Mesh,
  BoxGeometry,
  MeshBasicMaterial,
  Vector3,
} from "three";
import { anchorDelta, anchorTransforms } from "../packages/scene-core/anchors";
it("source point reaches target exactly and respects affine parent transforms", () => {
  const parent = new Group();
  parent.matrixAutoUpdate = false;
  parent.matrix.set(1, 0.2, 0, 2, 0, 2, 0, 3, 0, 0, 1, -1, 0, 0, 0, 1);
  const object = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  object.userData.atelierId = "piece";
  object.position.set(1, 1, 0);
  parent.add(object);
  parent.updateMatrixWorld(true);
  const source = {
      point: object.localToWorld(new Vector3(0.5, 0, 0)),
      normal: new Vector3(1, 0, 0),
    },
    target = { point: new Vector3(-4, 2, 5), normal: new Vector3(0, 1, 0) };
  const before = object.matrix.toArray(),
    result = anchorTransforms([object], source, target, true),
    point = new Vector3(0.5, 0, 0)
      .applyMatrix4(new Matrix4().fromArray(result.piece))
      .applyMatrix4(parent.matrixWorld);
  expect(point.distanceTo(target.point)).toBeLessThan(1e-8);
  expect(object.matrix.toArray()).toEqual(before);
  expect(
    source.normal
      .clone()
      .transformDirection(anchorDelta(source, target, true))
      .distanceTo(target.normal.clone().negate()),
  ).toBeLessThan(1e-8);
  object.geometry.dispose();
  object.material.dispose();
});
