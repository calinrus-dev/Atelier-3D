import { Object3D, Raycaster, Vector3 } from "three";

function solid(object: Object3D) {
  let current: Object3D | null = object;
  while (current) {
    if (
      !current.visible ||
      ["floor", "ceiling"].includes(current.userData.surfaceRole)
    )
      return false;
    current = current.parent;
  }
  return true;
}
/** Approximate body clearance at three heights, with sliding along obstacles. */
export function walkStep(
  root: Object3D,
  eye: Vector3,
  delta: Vector3,
  floor: number,
  eyeHeight: number,
) {
  root.updateMatrixWorld(true);
  const position = eye.clone(),
    radius = 0.18;
  const clear = (step: Vector3) => {
    const distance = step.length();
    if (distance < 1e-8) return true;
    const direction = step.clone().divideScalar(distance),
      side = new Vector3(-direction.z, 0, direction.x);
    for (const height of [
      0.25,
      Math.min(0.8, eyeHeight * 0.5),
      Math.max(0.45, eyeHeight - 0.12),
    ]) {
      for (const lateral of [-radius, 0, radius]) {
        const origin = position.clone().addScaledVector(side, lateral);
        origin.y = floor + height;
        if (
          new Raycaster(origin, direction, 0, distance + radius)
            .intersectObject(root, true)
            .some((h) => solid(h.object))
        )
          return false;
      }
    }
    return true;
  };
  if (clear(delta)) return position.add(delta);
  // Keep the unblocked part of a diagonal movement instead of sticking to a wall.
  for (const step of [new Vector3(delta.x, 0, 0), new Vector3(0, 0, delta.z)])
    if (clear(step)) position.add(step);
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
