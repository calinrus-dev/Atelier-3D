import {
  MathUtils,
  Spherical,
  PerspectiveCamera,
  OrthographicCamera,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import type { OrbitControls } from "three-stdlib";
import type { CameraState } from "../document";
import { matches, defaultBindings, type Bindings } from "./shortcuts";

export function cameraState(
  camera: PerspectiveCamera | OrthographicCamera,
  target: Vector3,
  fov: number,
): CameraState {
  return {
    position: camera.position.toArray(),
    target: target.toArray(),
    fov,
    ...(camera instanceof OrthographicCamera
      ? {
          projection: "orthographic" as const,
          verticalSpan: (camera.top - camera.bottom) / camera.zoom,
        }
      : {}),
  };
}

/** Long moves take longer, so the eye can follow them; short ones stay brisk. */
export const glideDuration = (metres: number) =>
  MathUtils.clamp(360 + metres * 140, 360, 1300);
export const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

export interface CameraNavigation {
  zoom: (amount: number) => void;
  pan: (x: number, y: number) => void;
  turn: (x: number, y: number) => void;
  fit: () => void;
  view: (direction: "top" | "front" | "perspective") => void;
  frame?: (ids?: readonly string[], animate?: boolean) => void;
}
/** Normalize continuous touchpad deltas, line wheels and page wheels. */
export function wheelZoom(
  delta: number,
  mode: number,
  pinch: boolean,
  height: number,
) {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? height : 1);
  return MathUtils.clamp(-pixels * (pinch ? 0.009 : 0.002), -0.5, 0.5);
}
/** Clamp elevation before applying rotation: crossing a pole must not wrap by a full turn. */
export function turnCamera(
  camera: PerspectiveCamera,
  target: Vector3,
  x: number,
  y: number,
) {
  const spherical = new Spherical().setFromVector3(
    camera.position.clone().sub(target),
  );
  spherical.theta += x;
  spherical.phi = MathUtils.clamp(spherical.phi + y, 0.015, Math.PI - 0.015);
  camera.position.copy(target).add(new Vector3().setFromSpherical(spherical));
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
}
export function panCamera(
  camera: PerspectiveCamera | OrthographicCamera,
  controls: OrbitControls,
  x: number,
  y: number,
  height: number,
) {
  const distance = camera.position.distanceTo(controls.target);
  const scale =
    (camera instanceof OrthographicCamera
      ? (camera.top - camera.bottom) / camera.zoom
      : 2 * distance * Math.tan(MathUtils.degToRad(camera.fov / 2))) /
    Math.max(1, height);
  const offset = new Vector3(1, 0, 0)
    .applyQuaternion(camera.quaternion)
    .multiplyScalar(-x * scale);
  offset.add(
    new Vector3(0, 1, 0)
      .applyQuaternion(camera.quaternion)
      .multiplyScalar(y * scale),
  );
  camera.position.add(offset);
  controls.target.add(offset);
  controls.update();
}
/** Dolly around a fixed world anchor. Its screen position stays unchanged. */
export function zoomAt(
  camera: PerspectiveCamera | OrthographicCamera,
  target: Vector3,
  amount: number,
  anchor: Vector3,
  minDistance = 0.015,
  maxDistance = 10000,
) {
  const distance = camera.position.distanceTo(target);
  let factor = Math.exp(-amount);
  if (camera instanceof OrthographicCamera) {
    const next = MathUtils.clamp(camera.zoom / factor, 0.005, 1000);
    factor = camera.zoom / next;
    camera.zoom = next;
    camera.updateProjectionMatrix();
    // Only shift in the view plane; orthographic zoom does not alter depth.
    const shift = anchor
      .clone()
      .sub(target)
      .multiplyScalar(1 - factor);
    camera.position.add(shift);
    target.add(shift);
  } else {
    factor =
      MathUtils.clamp(distance * factor, minDistance, maxDistance) /
      Math.max(distance, 1e-8);
    camera.position.sub(anchor).multiplyScalar(factor).add(anchor);
    target.sub(anchor).multiplyScalar(factor).add(anchor);
  }
  camera.updateMatrixWorld(true);
}
export function cursorOnTargetPlane(
  camera: PerspectiveCamera | OrthographicCamera,
  target: Vector3,
  x: number,
  y: number,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
) {
  const ray = new Raycaster();
  ray.setFromCamera(
    new Vector2(
      ((x - rect.left) / rect.width) * 2 - 1,
      1 - ((y - rect.top) / rect.height) * 2,
    ),
    camera,
  );
  const plane = new Plane().setFromNormalAndCoplanarPoint(
    camera.getWorldDirection(new Vector3()),
    target,
  );
  return ray.ray.intersectPlane(plane, new Vector3()) ?? target.clone();
}
export function navigationKey(
  event: KeyboardEvent | React.KeyboardEvent,
  nav: CameraNavigation,
  bindings: Bindings = defaultBindings,
) {
  if (matches(event, "zoomIn", bindings)) nav.zoom(0.16);
  else if (matches(event, "zoomOut", bindings)) nav.zoom(-0.16);
  else if (matches(event, "fit", bindings)) nav.fit();
  else if (matches(event, "top", bindings)) nav.view("top");
  else if (matches(event, "front", bindings)) nav.view("front");
  else if (matches(event, "perspective", bindings)) nav.view("perspective");
  else return false;
  event.preventDefault();
  return true;
}
