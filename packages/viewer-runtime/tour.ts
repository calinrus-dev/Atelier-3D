import { t as uiText } from "../i18n";
import { Matrix4, Quaternion, Vector3, type Object3D } from "three";
import type { CameraState } from "../document";
import { floorMeshes, supported } from "./walking";
import { capsuleClear } from "../scene-core/spatial-index";
/** Piecewise straight route: positions never overshoot through a wall at corners. */
export function tourCamera(
  points: CameraState[],
  progress: number,
): CameraState {
  if (points.length < 2)
    throw Error(uiText("El recorrido necesita al menos dos puntos"));
  const lengths = points
    .slice(1)
    .map((p, i) =>
      Math.max(
        0.15,
        new Vector3(...p.position).distanceTo(
          new Vector3(...points[i].position),
        ),
      ),
    );
  let distance =
      Math.max(0, Math.min(1, progress)) * lengths.reduce((a, b) => a + b, 0),
    i = 0;
  while (i < lengths.length - 1 && distance > lengths[i])
    distance -= lengths[i++];
  const t = Math.min(1, distance / lengths[i]),
    a = points[i],
    b = points[i + 1],
    position = new Vector3(...a.position).lerp(new Vector3(...b.position), t);
  const orientation = (p: CameraState) =>
    new Quaternion().setFromRotationMatrix(
      new Matrix4().lookAt(
        new Vector3(...p.position),
        new Vector3(...p.target),
        new Vector3(0, 1, 0),
      ),
    );
  const q = orientation(a).slerp(orientation(b), t * t * (3 - 2 * t));
  return {
    position: position.toArray(),
    target: position
      .clone()
      .add(new Vector3(0, 0, -1).applyQuaternion(q))
      .toArray(),
    fov: a.fov + (b.fov - a.fov) * t,
  };
}
export function validateTour(
  root: Object3D,
  points: CameraState[],
  height = 1.65,
) {
  const floors = floorMeshes(root);
  for (let segment = 0; segment < points.length - 1; segment++) {
    const a = new Vector3(...points[segment].position),
      b = new Vector3(...points[segment + 1].position),
      steps = Math.max(1, Math.ceil(a.distanceTo(b) / 0.1));
    for (let i = 0; i <= steps; i++) {
      const p = a.clone().lerp(b, i / steps);
      if (
        !supported(floors, p, p.y - height) ||
        !capsuleClear(root, p, p.y - height, height)
      )
        throw Error(
          uiText("El tramo {0} del recorrido atraviesa un obstáculo. Añade un punto en el paso de la puerta.", [segment + 1]),
        );
    }
  }
}
