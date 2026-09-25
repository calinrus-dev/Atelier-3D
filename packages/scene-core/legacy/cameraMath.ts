import { MathUtils, Vector3 } from "three";

/** Fit all eight bounds corners, including depth, to a perspective camera. */
export function fitDistance(
  size: Vector3,
  aspect: number,
  fov: number,
  direction: Vector3,
  room = false,
) {
  const forward = direction.clone().normalize();
  const right = new Vector3()
    .crossVectors(new Vector3(0, 1, 0), forward)
    .normalize();
  const up = new Vector3().crossVectors(forward, right).normalize();
  const tan = Math.tan(MathUtils.degToRad(fov) / 2);
  let distance = 0;
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) {
        if (room && x === 1 && y === 1 && z === 1) continue;
        const corner = new Vector3(
          (size.x * x) / 2,
          (size.y * y) / 2,
          (size.z * z) / 2,
        );
        if (room) corner.y += size.y * 0.12;
        distance = Math.max(
          distance,
          Math.abs(corner.dot(right)) / (tan * Math.max(0.2, aspect)) +
            corner.dot(forward),
          Math.abs(corner.dot(up)) / tan + corner.dot(forward),
        );
      }
  return distance * (room ? 1.04 : 1.1);
}
