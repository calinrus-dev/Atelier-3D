import { Box3, Matrix4, Object3D, Vector3 } from "three";

export function selectionCenter(objects: Object3D[]) {
  const bounds = new Box3();
  objects.forEach((o) => {
    o.updateWorldMatrix(true, true);
    bounds.expandByObject(o);
  });
  return bounds.isEmpty() ? new Vector3() : bounds.getCenter(new Vector3());
}

/** Keeps full affine matrices; parents never get reparented or decomposed. */
export class TransformSession {
  private initial: {
    object: Object3D;
    local: Matrix4;
    world: Matrix4;
    parentInverse: Matrix4;
  }[];
  private pivotInverse: Matrix4;
  constructor(objects: Object3D[], pivot: Matrix4) {
    this.pivotInverse = pivot.clone().invert();
    this.initial = objects.map((object) => {
      object.updateWorldMatrix(true, true);
      return {
        object,
        local: object.matrix.clone(),
        world: object.matrixWorld.clone(),
        parentInverse:
          object.parent?.matrixWorld.clone().invert() ?? new Matrix4(),
      };
    });
  }
  preview(pivot: Matrix4) {
    const delta = pivot.clone().multiply(this.pivotInverse);
    if (
      !delta.elements.every(Number.isFinite) ||
      Math.abs(delta.determinant()) < 1e-10
    )
      return false;
    for (const { object, world, parentInverse } of this.initial) {
      object.matrix.copy(parentInverse).multiply(delta).multiply(world);
      object.matrixAutoUpdate = false;
      object.updateMatrixWorld(true);
    }
    return true;
  }
  restore() {
    for (const { object, local } of this.initial) {
      object.matrix.copy(local);
      object.updateMatrixWorld(true);
    }
  }
  result() {
    return Object.fromEntries(
      this.initial.map(({ object }) => [
        object.userData.atelierId as string,
        object.matrix.toArray(),
      ]),
    );
  }
}
