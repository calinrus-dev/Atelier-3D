import {
  defaultGamepad,
  gamepadSettings,
  type GamepadSettings,
} from "./gamepad";
export type GestureOwner =
  "pending" | "orbit" | "pan" | "transform" | "walk" | "cancelled";
/** One pointer gesture owns one action until the next pointerdown. */
export class GestureSession {
  owner: GestureOwner = "pending";
  pointerId = -1;
  x = 0;
  y = 0;
  distance = 0;
  begin(e: { pointerId: number; clientX: number; clientY: number }) {
    this.pointerId = e.pointerId;
    this.x = e.clientX;
    this.y = e.clientY;
    this.distance = 0;
    this.owner = "pending";
  }
  move(e: { clientX: number; clientY: number }) {
    this.distance = Math.max(
      this.distance,
      Math.hypot(e.clientX - this.x, e.clientY - this.y),
    );
    return this.distance >= 4;
  }
  claim(owner: GestureOwner) {
    if (this.owner !== "pending" && this.owner !== owner) return false;
    this.owner = owner;
    return true;
  }
  cancel() {
    this.owner = "cancelled";
  }
  canClick() {
    return this.owner === "pending" && this.distance < 4;
  }
}

export interface NavigationSettings {
  gamepad: GamepadSettings;
  device: "mouse" | "touchpad";
  sensitivity: number;
  invertZoom: boolean;
  treeSelection: "keep" | "frame" | "isolate";
  snapStep: number;
  advancedAxes: boolean;
  rightDrag: "orbit" | "pan" | "menu";
  zoomSpeed: number;
  smoothZoom: boolean;
  zoomToCursor: boolean;
  walkSpeed: number;
  organicWalk: boolean;
  spatialVolume: number;
  xrMove: "teleport" | "continuous";
  xrTurn: "snap" | "smooth";
  xrAngle: number;
  xrVignette: boolean;
}
export const defaultNavigation: NavigationSettings = {
  gamepad: defaultGamepad,
  device: "mouse",
  sensitivity: 1,
  invertZoom: false,
  treeSelection: "frame",
  snapStep: 0.05,
  advancedAxes: false,
  rightDrag: "orbit",
  zoomSpeed: 1,
  smoothZoom: true,
  zoomToCursor: true,
  walkSpeed: 1.3,
  organicWalk: false,
  spatialVolume: 1,
  xrMove: "teleport",
  xrTurn: "snap",
  xrAngle: 30,
  xrVignette: true,
};
export function readNavigation(): NavigationSettings {
  try {
    const v = JSON.parse(localStorage.getItem("atelier-navigation") ?? "{}");
    return {
      gamepad: gamepadSettings(v.gamepad),
      device: v.device === "touchpad" ? "touchpad" : "mouse",
      sensitivity: [0.5, 0.75, 1, 1.5, 2].includes(v.sensitivity)
        ? v.sensitivity
        : 1,
      invertZoom: v.invertZoom === true,
      treeSelection: ["keep", "frame", "isolate"].includes(v.treeSelection)
        ? v.treeSelection
        : "frame",
      snapStep: [0.01, 0.05, 0.1].includes(v.snapStep) ? v.snapStep : 0.05,
      advancedAxes: v.advancedAxes === true,
      rightDrag: ["orbit", "pan", "menu"].includes(v.rightDrag)
        ? v.rightDrag
        : "orbit",
      zoomSpeed: [0.5, 0.75, 1, 1.5, 2].includes(v.zoomSpeed) ? v.zoomSpeed : 1,
      smoothZoom: v.smoothZoom !== false,
      zoomToCursor: v.zoomToCursor !== false,
      walkSpeed: [0.7, 1, 1.3, 1.8].includes(v.walkSpeed) ? v.walkSpeed : 1.3,
      organicWalk: v.organicWalk === true,
      spatialVolume:
        typeof v.spatialVolume === "number" && Number.isFinite(v.spatialVolume)
          ? Math.min(1, Math.max(0, v.spatialVolume))
          : 1,
      xrMove: v.xrMove === "continuous" ? "continuous" : "teleport",
      xrTurn: v.xrTurn === "smooth" ? "smooth" : "snap",
      xrVignette: v.xrVignette !== false,
      xrAngle: [15, 30, 45].includes(v.xrAngle) ? v.xrAngle : 30,
    };
  } catch {
    return { ...defaultNavigation };
  }
}
export function inputOwnsKeyboard(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    !!target.closest(
      'input, textarea, select, [contenteditable="true"], [role="dialog"], .command-popover, .context-menu',
    )
  );
}
