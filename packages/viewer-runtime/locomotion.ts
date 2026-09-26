import { Matrix3, Object3D, Raycaster, Vector3 } from "three";
import { capsuleClear } from "../scene-core/spatial-index";
/** Ballistic pointer stops at the first visible surface, never through a wall. */
export function teleportArc(
  root: Object3D,
  origin: Vector3,
  direction: Vector3,
  floor: number,
  height: number,
) {
  root.updateMatrixWorld(true);
  const points = [origin.clone()];
  let target: Vector3 | null = null;
  for (let i = 1; i <= 32; i++) {
    const t = i * 0.05;
    const next = origin.clone().addScaledVector(direction, t * 4);
    next.y -= 2.5 * t * t;
    const previous = points.at(-1)!;
    const delta = next.clone().sub(previous);
    const ray = new Raycaster(
      previous,
      delta.clone().normalize(),
      0,
      delta.length(),
    );
    const hit = ray.intersectObject(root, true).find((h) => {
      let o: Object3D | null = h.object;
      while (o) {
        if (!o.visible) return false;
        o = o.parent;
      }
      return true;
    });
    if (hit) {
      points.push(hit.point.clone());
      const normal = hit.face?.normal
        .clone()
        .applyMatrix3(new Matrix3().getNormalMatrix(hit.object.matrixWorld))
        .normalize();
      if (
        normal &&
        normal.y > 0.8 &&
        Math.abs(hit.point.y - floor) < 0.12 &&
        capsuleClear(
          root,
          hit.point.clone().add(new Vector3(0, height, 0)),
          floor,
          height,
        )
      )
        target = hit.point.clone();
      break;
    }
    points.push(next);
    if (next.y < floor - 0.5) break;
  }
  return { points, target };
}
export function dampVelocity(current: Vector3, target: Vector3, dt: number) {
  return current.lerp(target, 1 - Math.exp(-14 * Math.min(dt, 0.05)));
}
