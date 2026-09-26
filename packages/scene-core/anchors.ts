import { Matrix4, Quaternion, Vector3, type Object3D } from "three";
export interface Anchor {
  point: Vector3;
  normal: Vector3;
}
export function anchorDelta(source: Anchor, target: Anchor, align: boolean) {
  const rotate = align
    ? new Matrix4().makeRotationFromQuaternion(
        new Quaternion().setFromUnitVectors(
          source.normal.clone().normalize(),
          target.normal.clone().normalize().negate(),
        ),
      )
    : new Matrix4();
  return new Matrix4()
    .makeTranslation(target.point)
    .multiply(rotate)
    .multiply(new Matrix4().makeTranslation(source.point.clone().negate()));
}
export function anchorTransforms(
  objects: Object3D[],
  source: Anchor,
  target: Anchor,
  align: boolean,
) {
  const delta = anchorDelta(source, target, align);
  return Object.fromEntries(
    objects.map((o) => {
      o.updateWorldMatrix(true, false);
      return [
        o.userData.atelierId as string,
        (o.parent?.matrixWorld.clone().invert() ?? new Matrix4())
          .multiply(delta)
          .multiply(o.matrixWorld)
          .toArray(),
      ];
    }),
  );
}
