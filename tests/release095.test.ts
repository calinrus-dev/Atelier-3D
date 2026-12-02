import { expect, it } from "vitest";
import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  Matrix4,
  Vector3,
  Group,
} from "three";
import {
  newProject,
  defaultRoom,
  validateProject,
  type SceneNode,
} from "../packages/document";
import { defaultBudget } from "../packages/document/commercial";
import {
  defaultBehavior,
  behaviorProgress,
} from "../packages/document/behavior";
import { budgetLines } from "../packages/export-core/budget";
import {
  sectionContains,
  sectionPlanes,
} from "../packages/viewer-runtime/precision";
import {
  behaviorMatrix,
  applyBehaviors,
} from "../packages/scene-core/behaviors";
import {
  surfaceSnap,
  nearestSceneFeature,
} from "../packages/scene-core/snapping";
import { planRooms } from "../packages/document/plan";
import { boundedHistory } from "../apps/desktop/src/history";
import { environmentAtHour } from "../packages/document/environment";
import {
  makeResourcePack,
  unpackResources,
} from "../packages/document/resource-pack";
import { clearanceWarnings } from "../packages/scene-core/clearance";
import { roomTiles } from "../packages/document/spatial";
const node = (id: string, parentId: string | null = null): SceneNode => ({
  id,
  parentId,
  name: id,
  asset: "a".repeat(64),
  path: "",
  matrix: new Matrix4().toArray(),
  visible: true,
  published: true,
  locked: false,
  materials: {},
});
it("presupuesto respeta escala, impuestos, alternativas y ancestros ocultos", () => {
  const doc = newProject();
  doc.resources["a".repeat(64)] = { name: "test.glb", bytes: 20 };
  const room = {
    ...node("room"),
    roomConfig: { ...defaultRoom, width: 4, depth: 3 },
  };
  room.matrix = new Matrix4().makeScale(2, 1, 1).toArray();
  const price = { ...node("priced", "room"), commercial: { unitPrice: 19.99 } },
    hidden = { ...node("hidden"), visible: false },
    child = { ...node("child", "hidden"), commercial: { unitPrice: 999 } },
    unknown = { ...node("no-price", "room"), catalogId: "sku" };
  doc.nodes = [room, price, hidden, child, unknown];
  doc.budget = { ...defaultBudget, tax: 21, floorRate: 10 };
  const result = budgetLines(validateProject(doc));
  expect(result.floor).toBe(24);
  expect(result.subtotal).toBe(259.99);
  expect(result.tax).toBe(54.6);
  expect(result.total).toBe(314.59);
  expect(result.unpriced).toBe(1);
  expect(result.lines.some((l) => l.name === "child")).toBe(false);
});
it("reparte el céntimo de la tarifa agregada entre estancias y mantiene el subtotal del PDF", () => {
  const doc = newProject();
  doc.resources["a".repeat(64)] = { name: "estancia.glb", bytes: 42 };
  doc.nodes = ["a", "b"].map((id) => ({
    ...node(id),
    roomConfig: { ...defaultRoom, width: 5.005, depth: 1 },
  }));
  doc.budget = { ...defaultBudget, floorRate: 1, tax: 21 };
  const quote = budgetLines(validateProject(doc));
  expect(quote.rooms.map((r) => r.subtotal).sort()).toEqual([5, 5.01]);
  expect(quote.rooms.reduce((sum, r) => sum + r.subtotal, 0)).toBeCloseTo(
    quote.subtotal,
    9,
  );
  expect(quote.total).toBe(12.11);
});
it("cortes usan la misma semiplano de Three en todos los ejes", () => {
  for (const axis of ["x", "y", "z"] as const)
    for (const flip of [false, true]) {
      const s = { enabled: true, axis, position: 2, flip };
      for (const value of [1, 2, 3]) {
        const p = new Vector3();
        p[axis] = value;
        expect(sectionContains(p, s)).toBe(
          sectionPlanes(s)[0].distanceToPoint(p) >= 0,
        );
      }
    }
});
it("plano calibrado crea habitaciones métricas y rechaza una unión desconectada", () => {
  const rooms = planRooms(
    [{ x: 100, y: 100, width: 400, height: 300 }],
    0.01,
    [0, 0],
    2.7,
    0.15,
    false,
  );
  expect(rooms[0].config.width).toBe(4);
  expect(rooms[0].config.depth).toBe(3);
  expect(rooms[0].position).toEqual([3, 0, 2.5]);
  expect(() =>
    planRooms(
      [
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 300, y: 300, width: 100, height: 100 },
      ],
      0.01,
      [0, 0],
      2.7,
      0.15,
      true,
    ),
  ).toThrow();
  expect(() =>
    planRooms(
      [{ x: 0, y: 0, width: 100, height: 100 }],
      Infinity,
      [0, 0],
      2.7,
      0.15,
      false,
    ),
  ).toThrow();
});
it("imanes miden distancias mundiales con padres escalados y excluyen la selección", () => {
  const g = new Group(),
    m = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
  m.scale.set(2, 1, 3);
  g.add(m);
  g.updateMatrixWorld(true);
  expect(surfaceSnap(m, new Vector3(1.02, 0.49, 1.5), 0.08)?.kind).toBe(
    "vértice",
  );
  expect(surfaceSnap(m, new Vector3(1.5, 0.5, 1.5), 0.08)).toBeNull();
  expect(
    nearestSceneFeature(g, new Vector3(1.02, 0.49, 1.5), new Set([m])),
  ).toBeNull();
  m.geometry.dispose();
  m.material.dispose();
});
it("comportamientos no acumulan transformaciones y respetan pivote/tiempo", () => {
  const base = new Matrix4().makeTranslation(10, 0, 0).toArray(),
    b = {
      ...defaultBehavior,
      active: true,
      pivot: [1, 0, 0] as [number, number, number],
    };
  const m = behaviorMatrix(base, b, 0),
    pivot = new Vector3(1, 0, 0).applyMatrix4(m);
  expect(pivot.distanceTo(new Vector3(11, 0, 0))).toBeLessThan(1e-9);
  const root = new Group(),
    o = new Group();
  o.userData = {
    atelierId: "door",
    atelierBaseMatrix: base,
    atelierBehavior: { ...b, loop: true },
  };
  root.add(o);
  applyBehaviors(root, 1);
  const first = o.matrix.toArray();
  applyBehaviors(root, 5);
  applyBehaviors(root, 1);
  expect(o.matrix.toArray()).toEqual(first);
  expect(behaviorProgress({ ...b, kind: "spin", amount: 30 }, 1)).toBeCloseTo(
    Math.PI,
  );
});
it("historial retiene los pasos recientes y la iluminación cambia de noche a día", () => {
  const entries = Array.from({ length: 100 }, () => newProject());
  const history = boundedHistory(entries);
  expect(history.length).toBe(80);
  expect(history[0]).toBe(entries[20]);
  expect(environmentAtHour(12).sunIntensity).toBeGreaterThan(
    environmentAtHour(0).sunIntensity,
  );
});
it("paquetes conservan recursos y separan jerarquías e identificadores", () => {
  const doc = newProject();
  doc.resources["a".repeat(64)] = { name: "test.glb", bytes: 20 };
  const item = {
    id: "library",
    revision: "1",
    name: "Mueble",
    scope: { kind: "all-projects" as const },
    nodes: [node("a"), node("b", "a")],
    resources: doc.resources,
    thumbnail: "",
    category: "Muebles",
    tags: ["roble"],
    favorite: false,
  };
  const pack = makeResourcePack([item, item], "Dos piezas");
  const assets = unpackResources(pack);
  expect(assets).toHaveLength(2);
  expect(new Set(pack.nodes.map((n) => n.id)).size).toBe(4);
  expect(assets[0].nodes[1].parentId).toBe(assets[0].nodes[0].id);
  expect(assets[0].resources).toEqual(item.resources);
  pack.resourcePack!.entries[1].nodeIds[0] =
    pack.resourcePack!.entries[0].nodeIds[0];
  expect(() => unpackResources(pack)).toThrow();
});
it("pasos respetan escala mundial y umbral configurable", () => {
  const doc = newProject(),
    room = { ...node("room"), roomConfig: structuredClone(defaultRoom) };
  room.roomConfig.openings = [
    {
      id: "door",
      wall: roomTiles(defaultRoom).edges[0].id,
      kind: "door",
      offset: 1,
      width: 0.7,
      height: 2.1,
      sill: 0,
      frame: true,
      glass: false,
    },
  ];
  doc.nodes = [room];
  expect(clearanceWarnings(doc)).toHaveLength(1);
  expect(clearanceWarnings(doc, 0.65)).toHaveLength(0);
  room.matrix = new Matrix4().makeScale(2, 1, 2).toArray();
  expect(clearanceWarnings(doc)).toHaveLength(0);
});
