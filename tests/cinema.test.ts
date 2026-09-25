import { describe, expect, it } from "vitest";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import {
  identity,
  newProject,
  validateProject,
  frameCount,
} from "../packages/document";
import { filmDuration, makeShot, shotPresets } from "../packages/document/film";
import { removeNodes } from "../packages/document/selection";
import {
  compileFilm,
  sampleFilm,
  shotCamera,
  type FilmScene,
} from "../packages/viewer-runtime/cinema";
import { walkStep, xrAxes } from "../packages/viewer-runtime/walking";
const fixture = () => {
  const group = new Group(),
    object = new Mesh(new BoxGeometry(5, 2.7, 4));
  group.add(object);
  object.position.set(12, 1.35, -3);
  group.updateMatrixWorld(true);
  return {
    group,
    map: new Map([["room", object]]),
    dispose() {
      object.geometry.dispose();
    },
  } as unknown as FilmScene;
};
describe("secuencias de cámara", () => {
  it("mantiene planos activos en orden, duración exacta y transiciones en los límites", () => {
    const scene = fixture(),
      a = makeShot("room"),
      b = { ...makeShot("room", "push-in"), duration: 2 },
      off = { ...makeShot(null), enabled: false };
    const plan = compileFilm([b, off, a], scene, 16 / 9);
    expect(filmDuration([b, off, a])).toBe(6);
    expect(plan.map((p) => p.shot.id)).toEqual([b.id, a.id]);
    expect(sampleFilm(plan, 0).previous).toBeUndefined();
    expect(sampleFilm(plan, 2).previous?.shot.id).toBe(b.id);
    expect(sampleFilm(plan, 2).mix).toBe(0);
    expect(sampleFilm(plan, 2.4).mix).toBeGreaterThan(0);
    expect(sampleFilm(plan, 3).previous).toBeUndefined();
    expect(sampleFilm(plan, 6).current.shot.id).toBe(a.id);
    expect(sampleFilm(plan, 9).camera).toEqual(
      a && shotCamera(a, scene.map.get("room")!, 16 / 9, 1),
    );
    expect(() => compileFilm([off], scene, 1)).toThrow();
    expect(() => compileFilm([makeShot("missing")], scene, 1)).toThrow();
    scene.dispose();
  });
  it("evalúa las 14 cámaras de forma finita y reproducible en escenas desplazadas", () => {
    const scene = fixture(),
      object = scene.map.get("room")!;
    for (const preset of shotPresets.filter((p) => p !== "saved")) {
      const shot = makeShot("room", preset);
      for (const t of [0, 0.25, 0.5, 0.9, 1]) {
        const camera = shotCamera(shot, object, 1, t);
        expect(
          [...camera.position, ...camera.target, camera.fov].every(
            Number.isFinite,
          ),
        ).toBe(true);
        expect(camera).toEqual(shotCamera(shot, object, 1, t));
        expect(
          new Vector3(...camera.position).distanceTo(
            new Vector3(...camera.target),
          ),
        ).toBeGreaterThan(0.1);
      }
    }
    const saved = {
      ...makeShot("room", "saved"),
      camera: {
        position: [1, 2, 3] as [number, number, number],
        target: [0, 1, 0] as [number, number, number],
        fov: 45,
      },
    };
    expect(shotCamera(saved, object, 1, 0.7)).toEqual(saved.camera);
    scene.dispose();
  });
  it("valida referencias de planos, cámaras guardadas y eliminación de sus destinos", () => {
    const d = newProject(),
      hash = "a".repeat(64);
    d.resources[hash] = { name: "room", bytes: 1 };
    d.nodes = [
      {
        id: "room",
        name: "Room",
        parentId: null,
        asset: hash,
        path: "",
        matrix: identity(),
        visible: true,
        published: true,
        locked: false,
        materials: {},
      },
    ];
    d.film = { shots: [makeShot("room")] };
    expect(validateProject(d).film?.shots).toHaveLength(1);
    d.film.shots.push({ ...d.film.shots[0] });
    expect(() => validateProject(d)).toThrow(/duplicados/);
    d.film.shots = [makeShot("missing")];
    expect(() => validateProject(d)).toThrow(/ausente/);
    d.film.shots = [makeShot("room", "saved")];
    expect(() => validateProject(d)).toThrow(/cámara/);
    d.film.shots = [makeShot("room"), makeShot(null)];
    removeNodes(d, ["room"]);
    expect(d.film.shots).toHaveLength(1);
    expect(validateProject(d)).toBeTruthy();
    expect(frameCount(180, 60)).toBe(10800);
    expect(() => frameCount(181, 30)).toThrow();
    expect(() => frameCount(NaN, 30)).toThrow();
  });
});
describe("recorrido y entrada XR", () => {
  it("frena antes de paredes, desliza en diagonal y detecta obstáculos bajos", () => {
    const root = new Group(),
      wall = new Mesh(new BoxGeometry(0.1, 3, 5), new MeshBasicMaterial());
    wall.position.set(0.25, 1.5, 0);
    root.add(wall);
    const eye = new Vector3(0, 1.65, 0);
    expect(walkStep(root, eye, new Vector3(0.1, 0, 0), 0, 1.65).x).toBe(0);
    const slide = walkStep(root, eye, new Vector3(0.1, 0, -0.1), 0, 1.65);
    expect(slide.x).toBe(0);
    expect(slide.z).toBeCloseTo(-0.1);
    wall.visible = false;
    expect(walkStep(root, eye, new Vector3(0.1, 0, 0), 0, 1.65).x).toBeCloseTo(
      0.1,
    );
    wall.visible = true;
    wall.scale.y = 0.2;
    wall.position.y = 0.3;
    expect(walkStep(root, eye, new Vector3(0.1, 0, 0), 0, 1.65).x).toBe(0);
    wall.geometry.dispose();
    (wall.material as MeshBasicMaterial).dispose();
  });
  it("aplica zona muerta y acepta mandos con dos o cuatro ejes", () => {
    const axes = (values: number[]) =>
      xrAxes({ gamepad: { axes: values } as unknown as Gamepad });
    expect(axes([0.1, -0.1])).toEqual([0, 0]);
    expect(axes([0, 0, 1, -1])).toEqual([1, -1]);
    expect(xrAxes({ gamepad: undefined })).toEqual([0, 0]);
  });
});
