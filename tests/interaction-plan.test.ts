import { describe, it, expect } from "vitest";
import {
  OrthographicCamera,
  PerspectiveCamera,
  Vector3,
  Matrix4,
  Group,
  Mesh,
  BoxGeometry,
  Object3D,
} from "three";
import { GestureSession } from "../packages/viewer-runtime/interaction";
import {
  cursorOnTargetPlane,
  zoomAt,
} from "../packages/viewer-runtime/navigation";
import { sceneBuildKey, syncSceneState } from "../packages/scene-core";
import {
  newProject,
  defaultRoom,
  identity,
  type SceneNode,
} from "../packages/document";
import { createPlacementValidator } from "../packages/scene-core/constraints";

describe("gestos y cámara", () => {
  it("conserva el movimiento máximo, exclusividad y cancelación", () => {
    const g = new GestureSession();
    g.begin({ pointerId: 1, clientX: 0, clientY: 0 });
    expect(g.canClick()).toBe(true);
    g.move({ clientX: 20, clientY: 0 });
    g.move({ clientX: 0, clientY: 0 });
    expect(g.canClick()).toBe(false);
    expect(g.claim("transform")).toBe(true);
    expect(g.claim("orbit")).toBe(false);
    g.cancel();
    expect(g.canClick()).toBe(false);
    g.begin({ pointerId: 2, clientX: 1, clientY: 1 });
    expect(g.canClick()).toBe(true);
  });
  for (const orthographic of [false, true]) {
    it(`mantiene el ancla de zoom en pantalla (${orthographic ? "planta" : "perspectiva"})`, () => {
      const c = orthographic
        ? new OrthographicCamera(-8, 8, 5, -5, 0.01, 1000)
        : new PerspectiveCamera(38, 1.6, 0.01, 1000);
      c.position.set(6, 5, 8);
      const target = new Vector3(0, 1, 0);
      c.lookAt(target);
      c.updateMatrixWorld(true);
      const anchor = cursorOnTargetPlane(c, target, 220, 170, {
        left: 0,
        top: 0,
        width: 800,
        height: 500,
      });
      const before = anchor.clone().project(c);
      for (let i = 0; i < 30; i++) zoomAt(c, target, 0.01, anchor);
      const after = anchor.clone().project(c);
      expect(after.x).toBeCloseTo(before.x, 10);
      expect(after.y).toBeCloseTo(before.y, 10);
    });
  }
  it("es independiente de la frecuencia de los eventos y respeta distancia mínima", () => {
    const a = new PerspectiveCamera(),
      b = new PerspectiveCamera();
    a.position.set(0, 0, 10);
    b.position.copy(a.position);
    const ta = new Vector3(),
      tb = new Vector3(),
      anchor = new Vector3(1, 0, 0);
    zoomAt(a, ta, 0.5, anchor);
    for (let i = 0; i < 100; i++) zoomAt(b, tb, 0.005, anchor);
    expect(a.position.distanceTo(b.position)).toBeLessThan(1e-10);
    zoomAt(a, ta, 100, anchor, 0.05);
    expect(a.position.distanceTo(ta)).toBeCloseTo(0.05);
  });
});

describe("actualización de escena", () => {
  const node = (id: string, parentId: string | null = null): SceneNode => ({
    id,
    parentId,
    name: id,
    asset: "a".repeat(64),
    path: "",
    matrix: identity(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
  });
  for (const reflected of [false, true])
    it(`detecta mallas con centro desplazado y giro${reflected ? " reflejado" : ""}`, () => {
      const doc = newProject(),
        root = new Group();
      const a = new Mesh(new BoxGeometry(0.4, 0.4, 0.4).translate(2, 0, 0)),
        b = new Mesh(new BoxGeometry(0.4, 0.4, 0.4));
      const room = {
        ...node("room"),
        roomConfig: { ...defaultRoom, width: 8, depth: 8 },
      };
      const an = { ...node("a", "room"), catalogId: "a" },
        bn = { ...node("b", "room"), catalogId: "b" };
      bn.matrix = new Matrix4()
        .makeTranslation(0, 0.2, reflected ? 2 : -2)
        .toArray();
      b.matrixAutoUpdate = false;
      b.matrix.fromArray(bn.matrix);
      root.add(a, b);
      root.updateMatrixWorld(true);
      doc.nodes = [room, an, bn];
      const validate = createPlacementValidator(
        doc,
        new Map<string, Object3D>([
          ["room", root],
          ["a", a],
          ["b", b],
        ]),
      );
      const matrix = new Matrix4()
        .makeRotationY(Math.PI / 2)
        .scale(new Vector3(reflected ? -1 : 1, 1, 1));
      matrix.setPosition(0, 0.2, 0);
      expect(() => validate({ a: matrix.toArray() }, true)).toThrow(/solapa/);
      matrix.setPosition(-1, 0.2, 0);
      expect(() => validate({ a: matrix.toArray() }, true)).not.toThrow();
    });
  it("mover, renombrar, guardar o cambiar un acabado no recrea los recursos; otra geometría sí", () => {
    const doc = newProject();
    doc.nodes = [node("piece")];
    const key = sceneBuildKey(doc);
    doc.nodes[0].matrix[12] = 2;
    doc.nodes[0].name = "Sofá";
    doc.camera.position = [2, 3, 4];
    expect(sceneBuildKey(doc)).toBe(key);
    const group = new Group(),
      object = new Group();
    group.add(object);
    syncSceneState(doc, { group, map: new Map([["piece", object]]) });
    expect(object.matrixWorld.elements[12]).toBe(2);
    expect(object.name).toBe("Sofá");
    doc.nodes[0].materials["0"] = { color: "#ffffff" };
    expect(sceneBuildKey(doc)).toBe(key);
    doc.nodes[0].path = "1";
    expect(sceneBuildKey(doc)).not.toBe(key);
  });
  it("acepta un objeto bajo un tablero separado y rechaza atravesar sus patas", () => {
    const doc = newProject(),
      root = new Group(),
      table = new Group(),
      chair = new Mesh(new BoxGeometry(0.4, 0.4, 0.4));
    const room = { ...node("room"), roomConfig: defaultRoom };
    const tn = { ...node("table", "room"), catalogId: "table" },
      cn = { ...node("chair", "room"), catalogId: "chair" };
    cn.matrix = new Matrix4().makeTranslation(-1.5, 0.2, 0).toArray();
    chair.matrixAutoUpdate = false;
    chair.matrix.fromArray(cn.matrix);
    const top = new Mesh(new BoxGeometry(2, 0.1, 2));
    top.position.y = 1.5;
    table.add(top);
    for (const x of [-0.8, 0.8])
      for (const z of [-0.8, 0.8]) {
        const leg = new Mesh(new BoxGeometry(0.2, 1.5, 0.2));
        leg.position.set(x, 0.75, z);
        table.add(leg);
      }
    root.add(table, chair);
    root.updateMatrixWorld(true);
    doc.nodes = [room, tn, cn];
    const validate = createPlacementValidator(
      doc,
      new Map<string, Object3D>([
        ["room", root],
        ["table", table],
        ["chair", chair],
      ]),
    );
    expect(() =>
      validate({ chair: new Matrix4().makeTranslation(0, 0.2, 0).toArray() }),
    ).not.toThrow();
    expect(() =>
      validate({
        chair: new Matrix4().makeTranslation(0.8, 0.2, 0.8).toArray(),
      }),
    ).toThrow(/solapa/);
    expect(chair.matrix.toArray()).toEqual(cn.matrix);
  });
});
