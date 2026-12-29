import { t as uiText } from "../i18n";
import { Box3, Mesh, Object3D, Vector3 } from "three";

import {
  physicalVisible,
  inheritedPhysics,
  supportBelow,
  walkColliders,
} from "../scene-core/spatial-index";
export function floorMeshes(root: Object3D) {
  const floors: Mesh[] = [];
  root.traverse((o) => {
    if (
      !(o instanceof Mesh) ||
      (!["floor", "stairs"].includes(o.userData.surfaceRole) &&
        inheritedPhysics(o, "walkable") !== true)
    )
      return;
    if (!physicalVisible(o)) return;
    floors.push(o);
  });
  return floors;
}
export function floorAt(floors: Mesh[], point: Vector3, floor: number) {
  if (!floors.length) return floor;
  return (
    supportBelow(floors, new Vector3(point.x, floor + 0.241, point.z), 0.53)
      ?.y ?? null
  );
}
export function supported(floors: Mesh[], point: Vector3, floor: number) {
  return floorAt(floors, point, floor) !== null;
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
  const colliders = walkColliders(root);
  const clear = (p: Vector3) =>
    supported(floors, p, floor) && colliders.capsuleClear(p, floor, height);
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
  const free = candidates.find(clear);
  if (!free)
    throw Error(
      uiText(
        "No hay un punto libre para entrar. Despeja una zona o elige otra estancia.",
      ),
    );
  return free;
}
/** Bounded substeps prevent tunnelling; capsule slides against actual triangles. */
export function walkStep(
  root: Object3D,
  eye: Vector3,
  delta: Vector3,
  floor: number,
  eyeHeight: number,
) {
  const colliders = walkColliders(root);
  let currentFloor = floor;
  const clear = (p: Vector3) => {
    const floors = colliders.floorsAt(p);
    // Only a scene without any floor keeps the current height.
    if (colliders.hasFloor && !floors.length) return false;
    const nextFloor = floorAt(floors, p, currentFloor);
    if (nextFloor === null) return false;
    p.y = nextFloor + eyeHeight;
    return colliders.capsuleClear(p, nextFloor, eyeHeight);
  };
  const position = eye.clone(),
    count = Math.max(1, Math.ceil(delta.length() / 0.08)),
    step = delta.clone().divideScalar(count);
  step.y = 0;
  for (let i = 0; i < count; i++) {
    const next = position.clone().add(step);
    if (clear(next)) {
      position.copy(next);
      currentFloor = position.y - eyeHeight;
    } else
      for (const axis of [
        new Vector3(step.x, 0, 0),
        new Vector3(0, 0, step.z),
      ]) {
        const sliding = position.clone().add(axis);
        if (clear(sliding)) {
          position.copy(sliding);
          currentFloor = position.y - eyeHeight;
        }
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
