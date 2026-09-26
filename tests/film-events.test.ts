import { describe, expect, it } from "vitest";
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PointLight,
} from "three";
import { newProject, identity } from "../packages/document";
import { defaultBehavior } from "../packages/document/behavior";
import { makeShot } from "../packages/document/film";
import {
  FilmState,
  compileEvents,
} from "../packages/viewer-runtime/film-state";
describe("Estado temporal de vídeo", () => {
  it("reconstruye color, visibilidad, puerta y luz al avanzar y retroceder", () => {
    const doc = newProject(),
      hash = "a".repeat(64);
    doc.nodes = [
      {
        id: "door",
        name: "Puerta",
        parentId: null,
        asset: hash,
        path: "",
        matrix: identity(),
        visible: true,
        published: true,
        locked: false,
        materials: {},
        behavior: { ...defaultBehavior, duration: 1 },
      },
    ];
    doc.options = [
      {
        id: "finish",
        nodeId: "door",
        slot: 0,
        kind: "color",
        label: "Color",
        values: [
          { id: "red", label: "Rojo", color: "#ff0000" },
          { id: "blue", label: "Azul", color: "#0000ff" },
        ],
        initial: "red",
        published: true,
      },
    ];
    doc.selections = { finish: "red" };
    doc.lights = [
      {
        id: "light",
        name: "Luz",
        kind: "point",
        roomId: null,
        position: [0, 2, 0],
        target: [0, 0, 0],
        lumens: 1000,
        kelvin: 4000,
        range: 10,
        angle: 45,
        enabled: true,
        shadow: false,
      },
    ];
    const root = new Group(),
      mesh = new Mesh(
        new BoxGeometry(),
        new MeshStandardMaterial({ color: "red" }),
      ),
      light = new PointLight("white", 10);
    mesh.userData = {
      atelierId: "door",
      atelierBehavior: doc.nodes[0].behavior,
      atelierBaseMatrix: identity(),
    };
    light.userData.atelierLight = "light";
    root.add(mesh, light);
    const shot = {
      ...makeShot(null, "static"),
      duration: 4,
      events: [
        {
          id: "variant",
          kind: "variant" as const,
          at: 1,
          optionId: "finish",
          valueId: "blue",
        },
        {
          id: "light",
          kind: "light" as const,
          at: 1,
          lightId: "light",
          enabled: false,
        },
        {
          id: "open",
          kind: "behavior" as const,
          at: 1,
          nodeId: "door",
          active: true,
          duration: 1,
        },
      ],
    };
    const state = new FilmState(
      doc,
      { group: root, map: new Map([["door", mesh]]), dispose: () => {} },
      [shot],
    );
    state.apply(1.5);
    expect(mesh.material.color.getHexString()).toBe("0000ff");
    expect(light.visible).toBe(false);
    expect(mesh.matrix.elements[0]).toBeCloseTo(Math.cos(Math.PI / 4));
    const mid = mesh.matrix.clone();
    state.apply(3);
    expect(mesh.matrix.elements[0]).toBeCloseTo(0);
    state.apply(0.5);
    expect(mesh.material.color.getHexString()).toBe("ff0000");
    expect(light.visible).toBe(true);
    expect(mesh.matrix.equals(new Matrix4())).toBe(true);
    state.apply(1.5);
    expect(mesh.matrix.equals(mid)).toBe(true);
    state.dispose();
    expect(mesh.material.color.getHexString()).toBe("ff0000");
  });
  it("rechaza eventos fuera del plano y referencias retiradas", () => {
    const doc = newProject(),
      shot = makeShot(null, "static");
    shot.events = [
      { id: "bad", kind: "light", at: 20, lightId: "missing", enabled: true },
    ];
    expect(() => compileEvents([shot], doc)).toThrow(/duración/);
    shot.events[0].at = 0;
    expect(() => compileEvents([shot], doc)).toThrow(/luminaria/);
  });
});
