import { Vector3 } from "three";
import type { CameraState } from "../document";

const arrows = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);
/** Physical key state, independent of the operating system's repeat delay/rate. */
export class CameraKeys {
  private pressed = new Set<string>();
  shift = false;
  press(key: string, shift: boolean) {
    this.shift = shift;
    if (!arrows.has(key)) return false;
    const fresh = !this.pressed.has(key);
    this.pressed.add(key);
    return fresh;
  }
  release(key: string, shift: boolean) {
    this.pressed.delete(key);
    this.shift = shift;
  }
  clear() {
    this.pressed.clear();
    this.shift = false;
  }
  get active() {
    return this.pressed.size > 0;
  }
  direction() {
    const x =
      Number(this.pressed.has("ArrowRight")) -
      Number(this.pressed.has("ArrowLeft"));
    const y =
      Number(this.pressed.has("ArrowUp")) -
      Number(this.pressed.has("ArrowDown"));
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  }
}
export const isCameraArrow = (key: string) => arrows.has(key);

/** Furniture nudges follow the screen direction projected onto the floor. */
export function furnitureNudge(camera: CameraState, key: string, step: number) {
  if (key === "pageup") return new Vector3(0, step, 0);
  if (key === "pagedown") return new Vector3(0, -step, 0);
  const forward = new Vector3(...camera.target).sub(
    new Vector3(...camera.position),
  );
  forward.y = 0;
  if (camera.projection === "orthographic" || forward.lengthSq() < 1e-8)
    forward.set(0, 0, -1);
  forward.normalize();
  const right = forward.clone().cross(new Vector3(0, 1, 0));
  return (
    key === "arrowup" || key === "arrowdown" ? forward : right
  ).multiplyScalar(
    step * (key === "arrowleft" || key === "arrowdown" ? -1 : 1),
  );
}
