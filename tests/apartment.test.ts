import { describe, it, expect } from "vitest";
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  Raycaster,
  Vector3,
  DoubleSide,
  MeshStandardMaterial,
  SpotLight,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  defaultRoom,
  newProject,
  validateProject,
  type Project,
  type SceneNode,
} from "../packages/document";
import {
  roomArea,
  insideRoom,
  validateRoomShape,
  roomContainsRectangle,
} from "../packages/document/spatial";
import {
  architecturalSource,
  initializeRoom,
  configureRoom,
} from "../packages/scene-core/architecture";
import { importNodes, disposeSource } from "../packages/scene-core";
import {
  adjacentMatrix,
  connectRooms,
  mergeRooms,
  validateRoomPosition,
} from "../packages/scene-core/apartment";
import { roomGeometry } from "../packages/scene-core/room-geometry";
import {
  meshesOverlap,
  accelerateScene,
  capsuleClear,
} from "../packages/scene-core/spatial-index";
import { walkStep, walkStart } from "../packages/viewer-runtime/walking";
import { tourCamera, validateTour } from "../packages/viewer-runtime/tour";
import {
  sceneLights,
  MAX_LIGHT_SHADOWS,
} from "../packages/scene-core/scene-lights";
const hash = "a".repeat(64);
function room(doc: Project, name: string, width = 4, depth = 4) {
  const source = architecturalSource(),
    nodes = importNodes(source, hash),
    root = initializeRoom(nodes, { ...defaultRoom, width, depth });
  disposeSource(source);
  root.name = name;
  doc.nodes.push(...nodes);
  doc.resources[hash] = { name: "room.glb", bytes: 1 };
  return root;
}
function geometry(doc: Project, room: SceneNode) {
  const root = new Group();
  root.matrix.fromArray(room.matrix);
  root.matrixAutoUpdate = false;
  for (const n of doc.nodes.filter(
    (n) => n.parentId === room.id && n.surfaceRole,
  )) {
    const { geometry, decorations } = roomGeometry(room.roomConfig!, n),
      m = new Mesh(geometry, new MeshStandardMaterial({ side: DoubleSide }));
    m.matrix.fromArray(n.matrix);
    m.matrixAutoUpdate = false;
    m.userData.surfaceRole = n.surfaceRole;
    decorations.forEach((d) => m.add(d));
    root.add(m);
  }
  root.updateMatrixWorld(true);
  accelerateScene(root);
  return root;
}
describe("piso, huecos y navegación", () => {
  it("rechaza añadir una estancia sobre otra ya existente", () => {
    const d = newProject(),
      a = room(d, "A"),
      b = room(d, "B");
    expect(() => validateRoomPosition(d, b)).toThrow(/solapa/);
    b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
    expect(() => validateRoomPosition(d, b)).not.toThrow();
  });
  it("editar y eliminar una puerta conectada actualiza ambas caras", () => {
    const d = newProject(),
      a = room(d, "A"),
      b = room(d, "B");
    b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
    connectRooms(d, a.id, b.id);
    const next = structuredClone(a.roomConfig!);
    next.openings![0].width = 0.85;
    configureRoom(d.nodes, a.id, next);
    expect(b.roomConfig!.openings![0].width).toBe(0.85);
    configureRoom(d.nodes, a.id, { ...next, openings: [] });
    expect(b.roomConfig!.openings).toHaveLength(0);
  });
  it("combinar cuatro estancias no deja tabiques ni pilares artificiales en el centro", () => {
    const d = newProject(),
      a = room(d, "A"),
      b = room(d, "B"),
      c = room(d, "C"),
      e = room(d, "D");
    b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
    c.matrix = adjacentMatrix(a, c.roomConfig!, "south");
    e.matrix = adjacentMatrix(b, e.roomConfig!, "south");
    mergeRooms(d, [a.id, b.id, c.id, e.id]);
    expect(roomArea(a.roomConfig!)).toBeCloseTo(8.15 * 8.15, 5);
    expect(insideRoom(a.roomConfig!, 2.075, 2.075)).toBe(true);
    validateProject(d);
  });
  it("la huella completa debe caber en una planta en U aunque quepan sus esquinas", () => {
    const shape = {
      ...defaultRoom,
      cells: [
        { x: 0, z: 0, width: 1, depth: 4 },
        { x: 0, z: 0, width: 4, depth: 1 },
        { x: 3, z: 0, width: 1, depth: 4 },
      ],
    };
    expect(roomContainsRectangle(shape, 0.2, 3.8, 0.2, 3.8)).toBe(false);
    expect(roomContainsRectangle(shape, 0.2, 0.8, 0.2, 3.8)).toBe(true);
  });
  it("no camina fuera del suelo y busca una entrada libre de muebles", () => {
    const d = newProject(),
      a = room(d, "A");
    const root = geometry(d, a);
    root.children
      .filter((o) => o.userData.surfaceRole !== "floor")
      .forEach((o) => o.removeFromParent());
    const obstacle = new Mesh(new BoxGeometry(1, 2, 1));
    obstacle.position.y = 1;
    root.add(obstacle);
    root.updateMatrixWorld(true);
    const start = walkStart(root, root, new Vector3(0, 1.65, 0), 0, 1.65);
    expect(capsuleClear(root, start, 0, 1.65)).toBe(true);
    expect(
      walkStep(root, new Vector3(1, 1.65, 1), new Vector3(5, 0, 0), 0, 1.65).x,
    ).toBeLessThan(2.2);
    disposeSource(root);
  });
  it("orienta el foco en su matriz local para conservarlo en glTF", () => {
    const d = newProject(),
      r = room(d, "A"),
      root = new Group();
    d.lights = [
      {
        id: "spot",
        name: "Foco",
        roomId: null,
        kind: "spot",
        position: [1, 2, 3],
        target: [-1, 0, 0],
        kelvin: 3000,
        lumens: 800,
        range: 10,
        angle: 35,
        enabled: true,
        shadow: true,
      },
    ];
    const dispose = sceneLights(d, root, new Map([[r.id, root]]));
    root.updateMatrixWorld(true);
    const light = root.children[0] as SpotLight;
    const direction = new Vector3(0, 0, -1).applyQuaternion(light.quaternion);
    expect(
      direction.distanceTo(new Vector3(-2, -2, -3).normalize()),
    ).toBeLessThan(1e-6);
    expect(light.target.parent).toBe(light);
    expect(light.userData.atelierShadow).toBe(true);
    dispose();
  });
  it("conecta estancias con puertas coincidentes y mantiene habitaciones independientes", () => {
    const d = newProject(),
      a = room(d, "A"),
      b = room(d, "B", 3, 4);
    b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
    connectRooms(d, a.id, b.id);
    expect(d.nodes.filter((n) => n.roomConfig)).toHaveLength(2);
    expect(a.roomConfig?.openings).toHaveLength(1);
    expect(b.roomConfig?.openings).toHaveLength(1);
    const root = new Group();
    root.add(geometry(d, a), geometry(d, b));
    root.updateMatrixWorld(true);
    const start = new Vector3(1, 1.65, 0),
      end = walkStep(root, start, new Vector3(2.4, 0, 0), 0, 1.65);
    expect(end.x).toBeCloseTo(3.4, 4);
    expect(
      walkStep(root, new Vector3(1, 1.65, 1.4), new Vector3(2.4, 0, 0), 0, 1.65)
        .x,
    ).toBeLessThan(1.9);
    validateProject(JSON.parse(JSON.stringify(d)));
    disposeSource(root);
  });
  it("combina una L sin rellenar el hueco y conserva la posición mundial del mueble", () => {
    const d = newProject(),
      a = room(d, "Salón"),
      b = room(d, "Cocina", 3, 2);
    b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
    const furniture = {
      ...structuredClone(b),
      id: "sofa",
      roomConfig: undefined,
      parentId: b.id,
      matrix: new Matrix4().makeTranslation(0.4, 0, 0.2).toArray(),
      catalogId: "sofa",
    };
    d.nodes.push(furniture);
    const before = new Matrix4()
      .fromArray(b.matrix)
      .multiply(new Matrix4().fromArray(furniture.matrix));
    const merged = mergeRooms(d, [a.id, b.id]);
    expect(merged).toBe(a.id);
    expect(d.nodes.filter((n) => n.roomConfig)).toHaveLength(1);
    expect(
      new Matrix4()
        .fromArray(a.matrix)
        .multiply(new Matrix4().fromArray(furniture.matrix)).elements,
    ).toEqual(before.elements);
    expect(roomArea(a.roomConfig!)).toBeCloseTo(22.3);
    expect(insideRoom(a.roomConfig!, 4, 1.8)).toBe(false);
    expect(insideRoom(a.roomConfig!, 3, 0)).toBe(true);
    const root = geometry(d, a);
    expect(
      new Raycaster(
        new Vector3(4, 4, 1.8),
        new Vector3(0, -1, 0),
      ).intersectObject(root, true),
    ).toHaveLength(0);
    disposeSource(root);
    validateProject(d);
  });
  it("rechaza islas y huecos solapados, fuera del tramo o sin altura libre", () => {
    const d = newProject(),
      a = room(d, "A"),
      b = room(d, "B");
    b.matrix[12] = 20;
    expect(() => mergeRooms(d, [a.id, b.id])).toThrow(/contiguas/);
    const c = {
      ...defaultRoom,
      openings: [
        {
          id: "door",
          wall: "north",
          kind: "door" as const,
          offset: 1,
          width: 1,
          height: 2.1,
          sill: 0,
          frame: true,
          glass: false,
        },
      ],
    };
    validateRoomShape(c);
    expect(() =>
      validateRoomShape({
        ...c,
        openings: [
          ...c.openings,
          { ...c.openings[0], id: "other", offset: 1.5 },
        ],
      }),
    ).toThrow(/solaparse/);
    expect(() => validateRoomShape({ ...c, width: 1.5 })).toThrow(/dentro/);
  });
  it("una ventana deja pasar el rayo pero conserva antepecho y dintel", () => {
    const d = newProject(),
      a = room(d, "A");
    configureRoom(d.nodes, a.id, {
      ...a.roomConfig!,
      openings: [
        {
          id: "window",
          wall: "north",
          kind: "window",
          offset: 1.3,
          width: 1.4,
          height: 1.2,
          sill: 0.9,
          frame: true,
          glass: false,
        },
      ],
    });
    const root = geometry(d, a),
      wall = root.children.find((n) => n.userData.surfaceRole === "north")!;
    expect(
      new Raycaster(
        new Vector3(0, 1.4, 0),
        new Vector3(0, 0, -1),
      ).intersectObject(wall, true),
    ).toHaveLength(0);
    expect(
      new Raycaster(
        new Vector3(0, 0.4, 0),
        new Vector3(0, 0, -1),
      ).intersectObject(wall, true).length,
    ).toBeGreaterThan(0);
    disposeSource(root);
  });
  it("BVH distingue el hueco de una malla fusionada, intersección y contención", () => {
    const legs = [
        new BoxGeometry(0.2, 2, 0.2).translate(-1, 1, 0),
        new BoxGeometry(0.2, 2, 0.2).translate(1, 1, 0),
      ],
      frame = mergeGeometries(legs)!,
      cube = new BoxGeometry(0.4, 0.4, 0.4),
      m = new Matrix4();
    expect(
      meshesOverlap(frame, m, cube, new Matrix4().makeTranslation(0, 1, 0)),
    ).toBe(false);
    expect(
      meshesOverlap(frame, m, cube, new Matrix4().makeTranslation(1, 1, 0)),
    ).toBe(true);
    expect(meshesOverlap(new BoxGeometry(3, 3, 3), m, cube, m)).toBe(true);
    frame.dispose();
    cube.dispose();
    legs.forEach((g) => g.dispose());
  });
  it("recorrido determinista: comprueba obstáculos y no interpola por fuera del tramo", () => {
    const d = newProject(),
      a = room(d, "A"),
      root = geometry(d, a);
    const points = [
      {
        position: [0, 1.65, 1] as [number, number, number],
        target: [0, 1.65, 0] as [number, number, number],
        fov: 65,
      },
      {
        position: [0, 1.65, -1] as [number, number, number],
        target: [0, 1.65, -2] as [number, number, number],
        fov: 65,
      },
    ];
    validateTour(root, points);
    expect(tourCamera(points, 0.5).position).toEqual([0, 1.65, 0]);
    expect(tourCamera(points, 1).position).toEqual(points[1].position);
    expect(() =>
      validateTour(root, [points[0], { ...points[1], position: [4, 1.65, 0] }]),
    ).toThrow(/obstáculo/);
    expect(capsuleClear(root, new Vector3(1.95, 1.65, 0), 0, 1.65)).toBe(false);
    disposeSource(root);
  });
  it("luces en metros se vinculan a estancia, con presupuesto de sombras y potencia física", () => {
    const d = newProject(),
      r = room(d, "A"),
      root = new Group(),
      space = new Group();
    space.position.x = 4;
    root.add(space);
    d.lights = Array.from({ length: MAX_LIGHT_SHADOWS + 2 }, (_, i) => ({
      id: `light${i}`,
      name: "Techo",
      roomId: r.id,
      kind: "point",
      position: [0, 2.4, 0],
      target: [0, 0, 0],
      kelvin: 3000,
      lumens: 900,
      range: 10,
      angle: 45,
      enabled: true,
      shadow: true,
    }));
    const dispose = sceneLights(d, root, new Map([[r.id, space]]));
    root.updateMatrixWorld(true);
    expect(space.children.filter((o) => o.castShadow)).toHaveLength(
      MAX_LIGHT_SHADOWS,
    );
    expect(space.children[0].getWorldPosition(new Vector3()).x).toBe(4);
    validateProject(d);
    dispose();
    expect(space.children).toHaveLength(0);
  });
});
