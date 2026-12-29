import { describe, expect, it } from "vitest";
import {
  Box3,
  BoxGeometry,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Ray,
  Vector3,
  type Object3D,
} from "three";
import {
  newProject,
  validateProject,
  type Project,
} from "../packages/document";
import { defaultBehavior, type Behavior } from "../packages/document/behavior";
import {
  applyEditorTransaction,
  headingDegrees,
  localPoseMatrix,
} from "../packages/scene-core/automation";
import { applyBehaviors } from "../packages/scene-core/behaviors";
import {
  applyLiveEdit,
  type LiveEditAction,
} from "../packages/scene-core/live-edit";
import { Carry } from "../packages/viewer-runtime/xr-carry";

const HASH = "a".repeat(64);
const zUp = () => new Matrix4().makeRotationX(-Math.PI / 2);
const scaled = (x: number, y = x, z = x) => new Matrix4().makeScale(x, y, z);
/** The parents that useModelImport and CAD exports leave above a piece. */
const parents: [string, Matrix4][] = [
  ["Y-up m", new Matrix4()],
  ["Z-up m", zUp()],
  ["Y-up cm", scaled(0.01)],
  ["Z-up cm", zUp().multiply(scaled(0.01))],
  ["Y-up mm", scaled(0.001)],
  ["Z-up mm", zUp().multiply(scaled(0.001))],
  ["mirrored m", scaled(-1, 1, 1)],
  ["mirrored Z-up mm", zUp().multiply(scaled(-0.001, 0.001, 0.001))],
  [
    "turned, moved cm",
    new Matrix4()
      .makeTranslation(3, 0, -2)
      .multiply(new Matrix4().makeRotationY(0.5))
      .multiply(scaled(0.01)),
  ],
  ["stretched", scaled(2, 1, 0.5)],
];

/** Pieces whose world box is 2.00 x 0.80 x 0.90 m, authored in parent units. */
function imported(
  parent: Matrix4,
  places: Record<string, [number, number, number]>,
  own = new Matrix4(),
) {
  const doc = newProject("Importado"),
    map = new Map<string, Object3D>(),
    root = new Group(),
    inverse = parent.clone().invert();
  const add = (
    id: string,
    parentId: string | null,
    object: Object3D,
    matrix: Matrix4,
  ) => {
    object.userData.atelierId = id;
    object.matrixAutoUpdate = false;
    object.matrix.copy(matrix);
    map.set(id, object);
    doc.nodes.push({
      id,
      parentId,
      name: id,
      asset: HASH,
      path: "",
      matrix: matrix.toArray(),
      visible: true,
      published: true,
      locked: false,
      materials: {},
      ...(parentId ? { catalogId: id } : {}),
    });
  };
  doc.resources[HASH] = { name: "modelo.glb", bytes: 1 };
  add("modelo", null, root, parent);
  for (const [id, at] of Object.entries(places)) {
    const mesh = new Mesh(
      new BoxGeometry(2, 0.8, 0.9)
        .translate(0, 0.4, 0)
        .applyMatrix4(inverse.clone().multiply(own.clone().invert())),
      new MeshStandardMaterial(),
    );
    root.add(mesh);
    add(
      id,
      "modelo",
      mesh,
      inverse
        .clone()
        .multiply(new Matrix4().makeTranslation(...at))
        .multiply(own)
        .multiply(parent),
    );
  }
  root.updateMatrixWorld(true);
  return { doc: validateProject(doc), map, parent };
}
type Scene = ReturnType<typeof imported>;
const matrixOf = (doc: Project, id = "sofa") =>
  new Matrix4().fromArray(doc.nodes.find((n) => n.id === id)!.matrix);
/** What the edit did to the piece, measured in world metres. */
function measure({ doc, map, parent }: Scene, next: Project, id = "sofa") {
  const before = parent.clone().multiply(matrixOf(doc, id)),
    after = parent.clone().multiply(matrixOf(next, id)),
    geometry = (map.get(id) as Mesh).geometry;
  const motion = after.clone().multiply(before.clone().invert()),
    up = new Vector3(0, 1, 0).transformDirection(motion),
    x = new Vector3(1, 0, 0).transformDirection(motion),
    box = new Box3().setFromBufferAttribute(
      geometry.clone().applyMatrix4(after).getAttribute("position") as never,
    );
  return {
    tilt: MathUtils.radToDeg(Math.acos(Math.min(1, up.y))),
    turn: MathUtils.radToDeg(Math.atan2(-x.z, x.x)),
    size: box.getSize(new Vector3()),
    box,
    position: new Vector3().setFromMatrixPosition(after),
    handedness: Math.sign(motion.determinant()),
    finite: after.elements.every(Number.isFinite),
  };
}
const upright = (m: ReturnType<typeof measure>, turn: number) => {
  const c = Math.abs(Math.cos(MathUtils.degToRad(turn))),
    s = Math.abs(Math.sin(MathUtils.degToRad(turn)));
  expect(m.finite).toBe(true);
  expect(m.tilt).toBeLessThan(0.01);
  expect(m.turn).toBeCloseTo(turn, 3);
  expect(m.handedness).toBe(1);
  expect(Math.abs(m.size.y - 0.8)).toBeLessThan(0.001);
  expect(Math.abs(m.size.x - (2 * c + 0.9 * s))).toBeLessThan(0.001);
  expect(Math.abs(m.size.z - (2 * s + 0.9 * c))).toBeLessThan(0.001);
};
const rotate = (deltaDegrees: number): LiveEditAction => ({
  kind: "rotate",
  nodeId: "sofa",
  deltaDegrees,
});

describe.each(parents)("live edits under a %s parent", (_, parent) => {
  it("rotates 45 degrees about world up, on the spot", () => {
    const scene = imported(parent, { sofa: [1, 0, 0.5] });
    const m = measure(scene, applyLiveEdit(scene.doc, rotate(45), scene.map));
    upright(m, 45);
    expect(m.box.min.y).toBeCloseTo(0, 6);
    const center = m.box.getCenter(new Vector3());
    expect(center.x).toBeCloseTo(1, 4);
    expect(center.z).toBeCloseTo(0.5, 4);
  });

  it("rotates and places 11 m away from the origin", () => {
    const scene = imported(parent, { sofa: [11, 0, 0] });
    upright(
      measure(scene, applyLiveEdit(scene.doc, rotate(45), scene.map)),
      45,
    );
    const near = imported(parent, { sofa: [0, 0, 0] });
    // Same yaw as now, so only the position changes.
    const { yaw } = held(near, 0).result;
    const m = measure(
      near,
      applyLiveEdit(
        near.doc,
        {
          kind: "place",
          nodeId: "sofa",
          space: "world",
          position: [11, 0, 0],
          yaw,
        },
        near.map,
      ),
    );
    upright(m, 0);
    expect(m.position.distanceTo(new Vector3(11, 0, 0))).toBeLessThan(1e-6);
  });

  it("drops a carried piece exactly where the preview showed it", () => {
    const scene = imported(parent, { sofa: [10.5, 0, 0] });
    const { carry, result } = held(scene, 45);
    const shown = carry.object.matrixWorld.clone();
    const next = applyLiveEdit(
      scene.doc,
      { kind: "place", nodeId: "sofa", ...result },
      scene.map,
    );
    const m = measure(scene, next);
    upright(m, 45);
    expect(m.box.getCenter(new Vector3()).x).toBeCloseTo(11, 3);
    expect(m.box.min.y).toBeCloseTo(0, 6);
    const dropped = parent.clone().multiply(matrixOf(next));
    dropped.elements.forEach((v, i) =>
      expect(v).toBeCloseTo(shown.elements[i], 9),
    );
    carry.cancel();
    expect(carry.object.matrix.equals(matrixOf(scene.doc))).toBe(true);
  });
});

/** Drag the sofa half a metre along +X from above, turning it on the way. */
function held(scene: Scene, turn: number) {
  const start = new Vector3().setFromMatrixPosition(
    scene.parent.clone().multiply(matrixOf(scene.doc)),
  );
  const down = new Vector3(0, -1, 0),
    grabbed = start.clone().setY(0.8);
  const carry = new Carry(scene.doc, scene.map, "sofa", grabbed);
  if (turn) carry.rotate(turn);
  const eye = grabbed.clone().add(new Vector3(0.5, 2, 0));
  for (let i = 0; i < 120; i++) carry.update(new Ray(eye, down), 1 / 72);
  return { carry, result: carry.result()! };
}

describe("world frame details", () => {
  it.each<Pick<Behavior, "kind" | "axis" | "amount" | "pivot">>([
    { kind: "slide", axis: "x", amount: 1, pivot: [0, 0, 0] },
    { kind: "hinge", axis: "y", amount: 90, pivot: [2, 0, 0] },
    { kind: "spin", axis: "y", amount: 30, pivot: [2, 0, 0] },
  ])("rotates on the spot under a parent animated by $kind", (behavior) => {
    const scene = imported(new Matrix4(), { sofa: [0, 0, 0] }),
      root = scene.map.get("modelo")!;
    root.userData.atelierBaseMatrix = scene.doc.nodes[0].matrix;
    root.userData.atelierBehavior = {
      ...defaultBehavior,
      ...behavior,
      active: true,
    };
    applyBehaviors(root, 1);
    expect(root.matrix.equals(scene.parent)).toBe(false);
    const m = measure(scene, applyLiveEdit(scene.doc, rotate(90), scene.map));
    upright(m, 90);
    const center = m.box.getCenter(new Vector3()).toArray();
    expect(center.map((v) => +v.toFixed(4) + 0)).toEqual([0, 0.4, 0]);
  });

  it("reads the heading of an exact Z-up matrix from its X axis", () => {
    // makeRotationX leaves a 6e-17 residue in the Z axis that atan2 can read.
    const exact = new Matrix4().set(
      ...([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1] as const),
    );
    expect(headingDegrees(exact)).toBeCloseTo(0, 9);
    exact.premultiply(new Matrix4().makeRotationY(Math.PI / 4));
    expect(headingDegrees(exact)).toBeCloseTo(45, 9);
  });

  it("rejects a place without an explicit space", () => {
    const { doc, map } = imported(new Matrix4(), { sofa: [0, 0, 0] }),
      pose = { kind: "place", nodeId: "sofa", position: [1, 0, 0], yaw: 0 };
    expect(() => applyLiveEdit(doc, pose as never, map)).toThrow(/space/);
    expect(() =>
      applyLiveEdit(doc, { ...pose, space: "world" } as never, map),
    ).not.toThrow();
  });

  it("keeps a mirrored piece mirrored through turns and drops", () => {
    const scene = imported(zUp(), { sofa: [0, 0, 0] }, scaled(-1, 1, 1));
    expect(matrixOf(scene.doc).determinant()).toBeLessThan(0);
    const turned = applyLiveEdit(scene.doc, rotate(45), scene.map);
    upright(measure(scene, turned), 45);
    expect(matrixOf(turned).determinant()).toBeCloseTo(-1, 9);
    const next = applyLiveEdit(
      scene.doc,
      { kind: "place", nodeId: "sofa", ...held(scene, 30).result },
      scene.map,
    );
    upright(measure(scene, next), 30);
  });

  it("does not drift after a full turn", () => {
    const scene = imported(parents[5][1], { sofa: [2, 0, 1] });
    let next = scene.doc;
    for (let i = 0; i < 24; i++) {
      next = applyLiveEdit(next, rotate(15), scene.map);
      scene.map.get("sofa")!.matrix.copy(matrixOf(next));
      scene.map.get("sofa")!.updateMatrixWorld(true);
    }
    const m = measure(scene, next);
    upright(m, 0);
    expect(m.position.distanceTo(new Vector3(2, 0, 1))).toBeLessThan(1e-6);
  });

  it.each([parents[0], parents[5]])(
    "eases off a neighbour in metres along the floor (%s)",
    (_, parent) => {
      const scene = imported(parent, { sofa: [0, 0, 0], mesa: [0, 0, 1.2] });
      const m = measure(scene, applyLiveEdit(scene.doc, rotate(90), scene.map));
      upright(m, 90);
      expect(m.box.min.y).toBeCloseTo(0, 6);
      expect(m.box.max.z).toBeLessThan(0.775);
      const eased = Math.hypot(m.position.x, m.position.z);
      expect(eased).toBeGreaterThan(0.2);
      expect(eased).toBeLessThanOrEqual(0.701);
    },
  );

  it("limits positions in world metres and leaves the document alone", () => {
    const scene = imported(scaled(0.001), { sofa: [0, 0, 0] }),
      before = JSON.stringify(scene.doc);
    const transform = (pose: object) =>
      applyEditorTransaction(
        scene.doc,
        {
          version: 1,
          operations: [{ type: "transform", id: "sofa", ...pose }],
        },
        scene.map,
      ).document;
    expect(() =>
      transform({ space: "world", position: [1001, 0, 0] }),
    ).toThrow();
    // A world scale would be ambiguous for a model authored in millimetres.
    expect(() => transform({ space: "world", scale: 1 })).toThrow();
    expect(JSON.stringify(scene.doc)).toBe(before);
    const moved = transform({ space: "world", position: [999, 0, 0] });
    expect(matrixOf(moved).elements[12]).toBeCloseTo(999000, 6);
  });

  it("rejects a parent that cannot be inverted instead of writing NaN", () => {
    const scene = imported(new Matrix4(), { sofa: [0, 0, 0] });
    scene.doc.nodes[0].matrix = scaled(1, 0, 1).toArray();
    expect(() => applyLiveEdit(scene.doc, rotate(45), scene.map)).toThrow(
      /singular/,
    );
  });
});

describe("parent-space poses keep their meaning", () => {
  it("localPoseMatrix reads position, yaw and scale in parent coordinates", () => {
    const source = new Matrix4()
      .makeTranslation(100, 200, 300)
      .multiply(scaled(2));
    expect(localPoseMatrix(source.toArray(), {})).toEqual(source.toArray());
    expect(
      localPoseMatrix(source.toArray(), { position: [11, 12, 13] }),
    ).toEqual(source.clone().setPosition(11, 12, 13).toArray());
    const posed = localPoseMatrix(source.toArray(), {
      position: [11, 12, 13],
      yaw: 90,
      scale: 3,
    });
    const expected = new Matrix4()
      .makeTranslation(11, 12, 13)
      .multiply(new Matrix4().makeRotationY(Math.PI / 2))
      .multiply(scaled(3));
    posed.forEach((v, i) => expect(v).toBeCloseTo(expected.elements[i], 12));
  });

  it.each([{}, { space: "parent" }])(
    "a transform with %o stays in the units and axes of the parent",
    (space) => {
      const scene = imported(parents[5][1], { sofa: [0, 0, 0] }),
        pose = { position: [11, 12, 13] as [number, number, number], yaw: 30 };
      const { document } = applyEditorTransaction(
        scene.doc,
        {
          version: 1,
          operations: [{ type: "transform", id: "sofa", ...pose, ...space }],
        },
        scene.map,
      );
      expect(matrixOf(document).toArray()).toEqual(
        localPoseMatrix(matrixOf(scene.doc).toArray(), pose),
      );
      expect(matrixOf(document).elements.slice(12, 15)).toEqual([11, 12, 13]);
    },
  );
});
