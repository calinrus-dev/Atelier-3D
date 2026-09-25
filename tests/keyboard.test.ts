import { describe, it, expect } from "vitest";
import {
  CameraKeys,
  furnitureNudge,
} from "../packages/viewer-runtime/keyboard";
import { navigationKey } from "../packages/viewer-runtime/navigation";
import type { CameraState } from "../packages/document";

describe("teclado de cámara", () => {
  it("la repetición del SO no repite el impulso; las diagonales se normalizan", () => {
    const keys = new CameraKeys();
    expect(keys.press("ArrowRight", false)).toBe(true);
    for (let i = 0; i < 30; i++)
      expect(keys.press("ArrowRight", false)).toBe(false);
    keys.press("ArrowUp", false);
    expect(Math.hypot(keys.direction().x, keys.direction().y)).toBeCloseTo(1);
    keys.press("ArrowLeft", true);
    expect(keys.direction()).toEqual({ x: 0, y: 1 });
    keys.release("ArrowUp", true);
    expect(keys.direction()).toEqual({ x: 0, y: 0 });
    keys.clear();
    expect(keys.active).toBe(false);
    expect(keys.shift).toBe(false);
  });
  it("el antiguo router no ejecuta flechas por evento", () => {
    let calls = 0;
    const nav = {
      pan: () => calls++,
      turn: () => calls++,
      zoom: () => calls++,
      fit: () => calls++,
      view: () => calls++,
    };
    for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"])
      expect(
        navigationKey(
          {
            key,
            code: key,
            ctrlKey: false,
            preventDefault: () => {
              calls++;
            },
          } as KeyboardEvent,
          nav,
        ),
      ).toBe(false);
    expect(calls).toBe(0);
  });
  for (const reverse of [false, true])
    it(`mueve piezas según cámara ${reverse ? "trasera" : "frontal"}`, () => {
      const camera: CameraState = {
        position: [0, 3, reverse ? -5 : 5],
        target: [0, 0, 0],
        fov: 38,
      };
      const right = furnitureNudge(camera, "arrowright", 0.1),
        forward = furnitureNudge(camera, "arrowup", 0.1);
      expect(right.x).toBeCloseTo(reverse ? -0.1 : 0.1);
      expect(forward.z).toBeCloseTo(reverse ? 0.1 : -0.1);
      expect(right.length()).toBeCloseTo(0.1);
      expect(furnitureNudge(camera, "pageup", 0.01).y).toBe(0.01);
    });
  it("mantiene norte y derecha de pantalla en planta", () => {
    const camera: CameraState = {
      position: [0, 10, 0],
      target: [0, 0, 0],
      fov: 38,
      projection: "orthographic",
      verticalSpan: 8,
    };
    expect(furnitureNudge(camera, "arrowup", 0.1).toArray()).toEqual([
      0, 0, -0.1,
    ]);
    expect(furnitureNudge(camera, "arrowright", 0.1).x).toBe(0.1);
  });
});
