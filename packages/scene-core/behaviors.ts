import { Matrix4, Vector3, type Object3D } from "three";
import { behaviorProgress, type Behavior } from "../document/behavior";
export function behaviorMatrix(
  base: number[],
  b: Behavior,
  time: number,
  active = b.active,
  progress?: number,
) {
  const matrix = new Matrix4().fromArray(base);
  if (!b.enabled || b.kind === "switch") return matrix;
  const value = progress ?? behaviorProgress(b, time, active),
    axis = new Vector3(
      b.axis === "x" ? 1 : 0,
      b.axis === "y" ? 1 : 0,
      b.axis === "z" ? 1 : 0,
    );
  if (b.kind === "slide")
    return matrix.multiply(
      new Matrix4().makeTranslation(
        ...axis.multiplyScalar(value * b.amount).toArray(),
      ),
    );
  const pivot = new Vector3(...b.pivot),
    rotation = new Matrix4().makeRotationAxis(
      axis,
      b.kind === "spin" ? value : (value * b.amount * Math.PI) / 180,
    );
  return matrix
    .multiply(new Matrix4().makeTranslation(...pivot.toArray()))
    .multiply(rotation)
    .multiply(new Matrix4().makeTranslation(...pivot.negate().toArray()));
}
export function applyBehaviors(
  root: Object3D,
  time: number,
  overrides?: Map<string, boolean>,
  progress?: Map<string, number>,
) {
  const switches = new Map<string, boolean>();
  root.traverse((o) => {
    const b = o.userData.atelierBehavior as Behavior | undefined,
      base = o.userData.atelierBaseMatrix as number[] | undefined;
    if (!b || !base) return;
    const active = overrides?.get(o.userData.atelierId) ?? b.active;
    o.matrix.copy(
      behaviorMatrix(
        base,
        b,
        time,
        active,
        progress?.get(o.userData.atelierId),
      ),
    );
    o.matrixAutoUpdate = false;
    if (b.enabled && b.kind === "switch" && b.lightId)
      switches.set(
        b.lightId,
        b.loop ? behaviorProgress(b, time) > 0.5 : active,
      );
  });
  if (switches.size)
    root.traverse((o) => {
      const on = switches.get(o.userData.atelierLight);
      if (on !== undefined) o.visible = on;
    });
  root.updateMatrixWorld(true);
}
