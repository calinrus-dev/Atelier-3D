import { describe, it, expect } from "vitest";
import { PerspectiveCamera } from "three";
import { OrbitControls } from "three-stdlib";
import {
  wheelZoom,
  panCamera,
  navigationKey,
} from "../packages/viewer-runtime/navigation";
describe("normalización de navegación", () => {
  it("normaliza rueda por píxel, línea y página; conserva pinch continuo", () => {
    expect(wheelZoom(1, 1, false, 800)).toBeCloseTo(
      wheelZoom(16, 0, false, 800),
    );
    expect(wheelZoom(0.01, 2, false, 800)).toBeCloseTo(
      wheelZoom(8, 0, false, 800),
    );
    expect(wheelZoom(-2, 0, true, 800)).toBeGreaterThan(
      wheelZoom(-2, 0, false, 800),
    );
    expect(wheelZoom(10000, 0, false, 800)).toBe(-0.5);
    expect(wheelZoom(-10000, 0, false, 800)).toBe(0.5);
  });
  it("pan traslada cámara y objetivo sin cambiar distancia; respeta modificadores reservados", () => {
    const camera = new PerspectiveCamera(38, 1.6, 0.02, 1000);
    camera.position.set(6, 4, 8);
    const controls = new OrbitControls(camera);
    controls.target.set(0, 1, 0);
    controls.update();
    const distance = camera.position.distanceTo(controls.target),
      before = camera.position.clone();
    panCamera(camera, controls, 100, 20, 600);
    expect(camera.position.distanceTo(controls.target)).toBeCloseTo(
      distance,
      10,
    );
    expect(camera.position.distanceTo(before)).toBeGreaterThan(0.1);
    let zoomed = 0;
    const nav = {
      zoom: (v: number) => {
        zoomed += v;
      },
      pan: () => {},
      turn: () => {},
      fit: () => {},
      view: () => {},
    };
    const event = {
      key: "+",
      code: "Equal",
      ctrlKey: true,
      preventDefault: () => {},
    } as KeyboardEvent;
    expect(navigationKey(event, nav)).toBe(false);
    expect(zoomed).toBe(0);
    expect(
      navigationKey({ ...event, ctrlKey: false } as KeyboardEvent, nav),
    ).toBe(true);
    expect(zoomed).toBeGreaterThan(0);
    controls.dispose();
  });
});
