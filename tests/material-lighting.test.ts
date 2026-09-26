import { describe, expect, it } from "vitest";
import {
  Group,
  Matrix4,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  MeshPhysicalMaterial,
  RectAreaLight,
  Texture,
} from "three";
import {
  editableMaterial,
  applyPhysicalMaterial,
} from "../packages/scene-core/physical-material";
import { BehaviorPlayback } from "../packages/scene-core/behavior-playback";
import { defaultBehavior } from "../packages/document/behavior";
import { sceneLights } from "../packages/scene-core/scene-lights";
import { newProject, validateProject } from "../packages/document";
import { bakeRevision } from "../packages/document/bake";

describe("Materiales y luz", () => {
  it("promueve material a físico sin perder texturas ni flags de shader", () => {
    const source = new MeshStandardMaterial({
      map: new Texture(),
      color: "#cabbad",
    });
    const edit = {
      transmission: 0.95,
      ior: 1.45,
      thickness: 0.01,
      clearcoat: 0.4,
    };
    const m = editableMaterial(source, edit) as MeshPhysicalMaterial;
    applyPhysicalMaterial(m, edit);
    expect(m).toBeInstanceOf(MeshPhysicalMaterial);
    expect(m.defines).toHaveProperty("PHYSICAL");
    expect(m.map).toBe(source.map);
    expect(m.transmission).toBe(0.95);
    expect(m.color.equals(source.color)).toBe(true);
    expect(source).not.toHaveProperty("transmission");
  });
  it("reparte flujo luminoso según el área y conserva dirección local", () => {
    const doc = newProject("Luz");
    doc.lights = [
      {
        id: "panel",
        name: "Panel",
        kind: "area",
        roomId: null,
        position: [0, 2, 0],
        target: [0, 0, 0],
        width: 2,
        height: 1,
        lumens: 1000,
        kelvin: 4000,
        range: 10,
        angle: 45,
        enabled: true,
        shadow: true,
      },
    ];
    validateProject(doc);
    const root = new Group(),
      dispose = sceneLights(doc, root, new Map());
    const panel = root.children[0] as RectAreaLight;
    expect(panel).toBeInstanceOf(RectAreaLight);
    expect(panel.intensity).toBeCloseTo(1000 / (2 * Math.PI));
    expect(panel.castShadow).toBe(false);
    dispose();
    expect(root.children).toHaveLength(0);
  });
  it("revierte una puerta a mitad del movimiento sin saltar y respeta reducir movimiento", () => {
    const root = new Group(),
      door = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    door.userData = {
      atelierId: "door",
      atelierBaseMatrix: new Matrix4().toArray(),
      atelierBehavior: { ...defaultBehavior, duration: 1 },
    };
    root.add(door);
    const player = new BehaviorPlayback(),
      states = new Map<string, boolean>();
    player.update(root, 0, states);
    states.set("door", true);
    expect(player.update(root, 1, states)).toBe(true);
    player.update(root, 1.5, states);
    const halfway = door.matrix.clone();
    states.set("door", false);
    player.update(root, 1.5, states);
    expect(door.matrix.equals(halfway)).toBe(true);
    player.update(root, 2.5, states);
    expect(door.matrix.equals(new Matrix4())).toBe(true);
    states.set("door", true);
    expect(player.update(root, 3, states, true)).toBe(false);
    expect(door.matrix.elements[0]).toBeCloseTo(0);
  });
  it("el cálculo no caduca por cambiar cámara o nombre; sí por luz", async () => {
    const doc = newProject("Prueba"),
      before = await bakeRevision(doc);
    doc.name = "Otro";
    doc.camera.position[0] += 1;
    expect(await bakeRevision(doc)).toBe(before);
    doc.lighting = {
      background: "auto",
      exposure: 1,
      environment: {
        preset: "night",
        sunIntensity: 0,
        sunAzimuth: 0,
        sunElevation: 30,
        sunKelvin: 5000,
        ambient: 0,
        reflections: 0,
      },
    };
    expect(await bakeRevision(doc)).not.toBe(before);
  });
});
