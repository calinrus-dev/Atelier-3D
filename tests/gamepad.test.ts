import { describe, it, expect } from "vitest";
import {
  defaultGamepad,
  GamepadReader,
  gamepadSettings,
  radialStick,
  type PadLike,
} from "../packages/viewer-runtime/gamepad";
const pad = (axes = [0, 0, 0, 0], buttons: number[] = []): PadLike => ({
  id: "Test Xbox",
  index: 0,
  connected: true,
  mapping: "standard",
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({
    pressed: buttons.includes(i),
    value: buttons.includes(i) ? 1 : 0,
    touched: buttons.includes(i),
  })),
});
describe("controller navigation", () => {
  it("suppresses drift and keeps analog strength and diagonal speed bounded", () => {
    expect(radialStick(0.1, 0.05, 0.18)).toEqual([0, 0]);
    expect(Math.hypot(...radialStick(1, 1, 0.18))).toBeCloseTo(1);
    expect(radialStick(0.59, 0, 0.18)[0]).toBeCloseTo(0.5);
  });
  it("requires neutral input after connection, focus loss and disconnect", () => {
    const r = new GamepadReader();
    expect(r.read(pad([1, 0, 0, 0]), defaultGamepad).moveX).toBe(0);
    r.read(pad(), defaultGamepad);
    expect(r.read(pad([1, 0, 0, 0]), defaultGamepad).moveX).toBe(1);
    r.read(pad(), defaultGamepad, false);
    expect(r.read(pad([1, 0, 0, 0]), defaultGamepad).moveX).toBe(0);
    r.read(null, defaultGamepad);
    expect(r.read(pad([1, 0, 0, 0]), defaultGamepad).moveX).toBe(0);
  });
  it("dispatches buttons once, pauses and supports reassignment", () => {
    const r = new GamepadReader();
    r.read(pad(), defaultGamepad);
    expect(r.read(pad([0, 0, 0, 0], [0]), defaultGamepad).actions).toEqual([
      "interact",
    ]);
    expect(r.read(pad([0, 0, 0, 0], [0]), defaultGamepad).actions).toEqual([]);
    r.read(pad(), defaultGamepad);
    expect(r.read(pad([1, 0, 0, 0], [9]), defaultGamepad).paused).toBe(true);
    expect(r.read(pad([1, 0, 0, 0]), defaultGamepad).moveX).toBe(0);
    r.read(pad(), defaultGamepad);
    expect(r.read(pad([0, 0, 0, 0], [9]), defaultGamepad).paused).toBe(false);
    r.read(pad(), defaultGamepad);
    expect(
      r.read(pad([0, 0, 0, 0], [3]), { ...defaultGamepad, interact: 3 })
        .actions,
    ).toEqual(["interact"]);
    expect(gamepadSettings({ deadzone: 99, moveX: -3 }).deadzone).toBe(0.4);
  });
});
