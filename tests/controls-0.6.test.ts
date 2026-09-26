import { describe, it, expect } from "vitest";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import {
  bindingError,
  defaultBindings,
  keyChord,
  matches,
} from "../packages/viewer-runtime/shortcuts";
import {
  teleportArc,
  dampVelocity,
} from "../packages/viewer-runtime/locomotion";
import { accelerateScene } from "../packages/scene-core/spatial-index";
function event(key: string, mods: Partial<KeyboardEvent> = {}) {
  return {
    key,
    code: key,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...mods,
  } as KeyboardEvent;
}
describe("atajos configurables", () => {
  it("cambia la combinación sin mantener activa la anterior", () => {
    const bindings = { ...defaultBindings, move: "G", save: "Ctrl+Shift+S" };
    expect(matches(event("g"), "move", bindings)).toBe(true);
    expect(matches(event("m"), "move", bindings)).toBe(false);
    expect(matches(event("s", { ctrlKey: true }), "save", bindings)).toBe(
      false,
    );
    expect(
      matches(event("s", { ctrlKey: true, shiftKey: true }), "save", bindings),
    ).toBe(true);
  });
  it("detecta colisiones, teclas reservadas y atajos de sistema", () => {
    expect(bindingError("move", "F", defaultBindings)).toContain("Centrar");
    expect(bindingError("move", "Escape", defaultBindings)).toContain(
      "reservada",
    );
    expect(bindingError("move", "Ctrl+W", defaultBindings)).toContain(
      "sistema",
    );
    expect(bindingError("move", "G", defaultBindings)).toBeNull();
  });
  it("conserva aliases y normaliza zoom y teclado de Windows", () => {
    expect(keyChord(event("+", { shiftKey: true }))).toBe("+");
    expect(
      matches(
        event("z", { ctrlKey: true, shiftKey: true }),
        "redo",
        defaultBindings,
      ),
    ).toBe(true);
    expect(matches(event("Home"), "fit", defaultBindings)).toBe(true);
    expect(matches(event("v", { altKey: true }), "walk", defaultBindings)).toBe(
      false,
    );
  });
});
describe("recorrido y teletransporte", () => {
  const world = () => {
    const root = new Group(),
      floor = new Mesh(new BoxGeometry(10, 0.1, 10), new MeshBasicMaterial());
    floor.position.y = -0.05;
    floor.userData.surfaceRole = "floor";
    root.add(floor);
    accelerateScene(root);
    return root;
  };
  it("admite suelo libre y bloquea pared, mueble y vacío", () => {
    const root = world(),
      origin = new Vector3(0, 1.4, 2),
      dir = new Vector3(0, -0.3, -1).normalize();
    const arc = teleportArc(root, origin, dir, 0, 1.65);
    expect(arc.target).not.toBeNull();
    const wall = new Mesh(new BoxGeometry(4, 3, 0.2), new MeshBasicMaterial());
    wall.position.set(0, 1.5, 1);
    root.add(wall);
    accelerateScene(root);
    expect(teleportArc(root, origin, dir, 0, 1.65).target).toBeNull();
    root.remove(wall);
    const furniture = new Mesh(
      new BoxGeometry(0.6, 1, 0.6),
      new MeshBasicMaterial(),
    );
    furniture.position.copy(arc.target!);
    furniture.position.y = 0.5;
    root.add(furniture);
    accelerateScene(root);
    expect(teleportArc(root, origin, dir, 0, 1.65).target).toBeNull();
    expect(teleportArc(new Group(), origin, dir, 0, 1.65).target).toBeNull();
  });
  it("la aceleración no depende de 60 o 120 Hz", () => {
    const a = new Vector3(),
      b = new Vector3(),
      target = new Vector3(0, 0, -1.3);
    for (let i = 0; i < 60; i++) dampVelocity(a, target, 1 / 60);
    for (let i = 0; i < 120; i++) dampVelocity(b, target, 1 / 120);
    expect(a.distanceTo(b)).toBeLessThan(1e-9);
    expect(a.length()).toBeLessThanOrEqual(1.3);
  });
});
