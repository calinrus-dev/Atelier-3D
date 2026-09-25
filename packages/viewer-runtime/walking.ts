import { Box3, Mesh, Object3D, Raycaster, Vector3 } from "three";

import { capsuleClear } from "../scene-core/spatial-index";
function floorMeshes(root: Object3D) {
  const floors: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh && o.userData.surfaceRole === "floor") floors.push(o);
  });
  return floors;
}
function supported(floors: Mesh[], point: Vector3, floor: number) {
  if (!floors.length) return true; // Imported scenes may have no architectural tags.
  const ray = new Raycaster(
    new Vector3(point.x, floor + 0.25, point.z),
    new Vector3(0, -1, 0),
    0,
    0.5,
  );
  return ray.intersectObjects(floors, false).length > 0;
}
/** Choose a free point on this room's actual floor, including concave plans. */
export function walkStart(
  root: Object3D,
  space: Object3D,
  preferred: Vector3,
  floor: number,
  height: number,
) {
  const floors = floorMeshes(space),
    bounds = new Box3().setFromObject(space);
  const clear = (p: Vector3) =>
    supported(floors, p, floor) && capsuleClear(root, p, floor, height);
  if (clear(preferred)) return preferred;
  const candidates: Vector3[] = [];
  const step = Math.max(
    0.35,
    Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) / 50,
  );
  for (let x = bounds.min.x + 0.25; x < bounds.max.x; x += step)
    for (let z = bounds.min.z + 0.25; z < bounds.max.z; z += step)
      candidates.push(new Vector3(x, floor + height, z));
  candidates.sort(
    (a, b) => a.distanceToSquared(preferred) - b.distanceToSquared(preferred),
  );
  return candidates.find(clear) ?? preferred;
}
/** Bounded substeps prevent tunnelling; capsule slides against actual triangles. */
export function walkStep(
  root: Object3D,
  eye: Vector3,
  delta: Vector3,
  floor: number,
  eyeHeight: number,
) {
  const floors = floorMeshes(root);
  const clear = (p: Vector3) =>
    supported(floors, p, floor) && capsuleClear(root, p, floor, eyeHeight);
  const position = eye.clone(),
    count = Math.max(1, Math.ceil(delta.length() / 0.08)),
    step = delta.clone().divideScalar(count);
  for (let i = 0; i < count; i++) {
    const next = position.clone().add(step);
    if (clear(next)) position.copy(next);
    else
      for (const axis of [
        new Vector3(step.x, 0, 0),
        new Vector3(0, 0, step.z),
      ]) {
        const sliding = position.clone().add(axis);
        if (clear(sliding)) position.copy(sliding);
      }
  }
  return position;
}

export function xrAxes(source: Pick<XRInputSource, "gamepad">) {
  const axes = source.gamepad?.axes ?? [];
  const pair =
    axes.length >= 4 ? [axes[2], axes[3]] : [axes[0] ?? 0, axes[1] ?? 0];
  return pair.map((n) =>
    Math.abs(n) < 0.2 ? 0 : (Math.sign(n) * (Math.abs(n) - 0.2)) / 0.8,
  );
}
