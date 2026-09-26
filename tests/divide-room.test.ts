import { expect, it } from "vitest";
import { Group, Mesh, BoxGeometry, MeshStandardMaterial, Matrix4 } from "three";
import { defaultRoom, newProject, validateProject } from "../packages/document";
import {
  initializeRoom,
  architecturalSource,
  configureRoom,
} from "../packages/scene-core/architecture";
import { importNodes, disposeSource } from "../packages/scene-core";
import {
  roomArea,
  roomTiles,
  edgeForOpening,
} from "../packages/document/spatial";
import { divideRoom } from "../packages/scene-core/divide-room";
import { mergeRooms } from "../packages/scene-core/apartment";
import { sharedWalls } from "../packages/scene-core/shared-walls";
function fixture() {
  const source = architecturalSource(),
    d = newProject(),
    hash = "a".repeat(64);
  d.nodes = importNodes(source, hash);
  const r = initializeRoom(d.nodes, defaultRoom);
  d.resources[hash] = { name: "room", bytes: 20 };
  disposeSource(source);
  return { d, r };
}
it("divide and recombine retain exterior openings and zones with a single shared wall", () => {
  const { d, r } = fixture(),
    north = roomTiles(r.roomConfig!).edges.find((e) => e.side === "north")!;
  configureRoom(d.nodes, r.id, {
    ...r.roomConfig!,
    openings: [
      {
        id: "window",
        wall: north.id,
        offset: 0.4,
        width: 1,
        height: 1,
        sill: 1,
        kind: "window",
        frame: true,
        glass: true,
      },
    ],
  });
  d.zones = [{ id: "zone", name: "Zona", roomIds: [r.id] }];
  const before = JSON.stringify(d);
  const split = divideRoom(d, r.id, "x", 0);
  expect(JSON.stringify(d)).toBe(before);
  expect(split.doc.nodes.filter((n) => n.roomConfig)).toHaveLength(2);
  expect(sharedWalls(split.doc)).toHaveLength(1);
  expect(split.doc.zones![0].roomIds).toHaveLength(2);
  const rooms = split.doc.nodes.filter((n) => n.roomConfig);
  expect(rooms.reduce((n, r) => n + roomArea(r.roomConfig!), 0)).toBeCloseTo(
    19.4,
  );
  const window = rooms
    .flatMap((r) => (r.roomConfig!.openings ?? []).map((o) => ({ r, o })))
    .find(({ o }) => o.id === "window")!;
  expect(
    edgeForOpening(roomTiles(window.r.roomConfig!).edges, window.o),
  ).toBeDefined();
  const merged = mergeRooms(
    split.doc,
    rooms.map((r) => r.id),
  );
  expect(
    roomArea(split.doc.nodes.find((n) => n.id === merged)!.roomConfig!),
  ).toBeCloseTo(20);
  expect(() => validateProject(split.doc)).not.toThrow();
  expect(split.doc.zones![0].roomIds).toHaveLength(1);
});
it("division uses world geometry to assign furniture and refuses to bisect it", () => {
  const { d, r } = fixture(),
    source = d.nodes.find((n) => n.surfaceRole === "north")!,
    piece = {
      ...structuredClone(source),
      id: "piece",
      surfaceRole: undefined,
      name: "Mueble",
      matrix: new Matrix4().makeTranslation(1.5, 0.5, 0).toArray(),
    };
  d.nodes.push(piece);
  const root = new Group(),
    mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
  mesh.position.set(1.5, 0.5, 0);
  root.add(mesh);
  root.updateMatrixWorld(true);
  const map = new Map([[piece.id, mesh]]),
    split = divideRoom(d, r.id, "x", 0, map);
  expect(split.doc.nodes.find((n) => n.id === piece.id)?.parentId).toBe(
    split.roomId,
  );
  const before = JSON.stringify(d);
  expect(() => divideRoom(d, r.id, "x", 1.2, map)).toThrow(/atravesaría/);
  expect(JSON.stringify(d)).toBe(before);
  mesh.geometry.dispose();
  mesh.material.dispose();
});
it("a wall cannot silently remove a window or a slab opening", () => {
  const { d, r } = fixture(),
    north = roomTiles(r.roomConfig!).edges.find((e) => e.side === "north")!;
  configureRoom(d.nodes, r.id, {
    ...r.roomConfig!,
    openings: [
      {
        id: "window",
        wall: north.id,
        offset: 2,
        width: 1,
        height: 1,
        sill: 1,
        kind: "window",
        frame: true,
        glass: true,
      },
    ],
  });
  expect(() => divideRoom(d, r.id, "x", 0)).toThrow(/puerta o ventana/);
  configureRoom(d.nodes, r.id, {
    ...r.roomConfig!,
    openings: [],
    slabOpenings: [
      { id: "hole", x: -0.5, z: -0.5, width: 1, depth: 1, surface: "both" },
    ],
  });
  expect(() => divideRoom(d, r.id, "x", 0)).toThrow(/hueco/);
});
