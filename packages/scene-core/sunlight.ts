import {
  Box3,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  type Object3D,
} from "three";
import type { Environment } from "../document/environment";

/** Direction from the scene towards the sun. Existing manual presets measure azimuth from +Z. */
export function sunDirection(
  environment: Pick<Environment, "sunAzimuth" | "sunElevation">,
) {
  const az = (environment.sunAzimuth * Math.PI) / 180,
    el = (environment.sunElevation * Math.PI) / 180;
  return new Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    Math.cos(az) * Math.cos(el),
  );
}

/** A render-only receiver, kept outside authored geometry, traversal, quantities and walk physics. */
export function studyGround(root: Object3D, environment: Environment, bounds?: Box3) {
  if (!environment.studyGround) return null;
  const box = bounds ?? new Box3().setFromObject(root);
  if (box.isEmpty()) return null;
  const size = box.getSize(new Vector3()),
    center = box.getCenter(new Vector3());
  const shadowLength =
    size.y / Math.tan((Math.max(5, environment.sunElevation) * Math.PI) / 180);
  const span = Math.max(12, Math.max(size.x, size.z) * 1.5 + 2 * shadowLength);
  const mesh = new Mesh(
    new PlaneGeometry(span, span),
    new MeshStandardMaterial({ color: 0xbab9ad, metalness: 0, roughness: 1 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(center.x, box.min.y - 0.01, center.z);
  mesh.receiveShadow = true;
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
