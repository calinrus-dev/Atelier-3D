import { expect, it } from "vitest";
import {
  Box3,
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from "three";
import { defaultRoom, newProject, type Project } from "../packages/document";
import { roomTiles, edgeForOpening } from "../packages/document/spatial";
import { duplicateNodes } from "../packages/document/selection";
import {
  architecturalSource,
  initializeRoom,
  configureRoom,
} from "../packages/scene-core/architecture";
import { importNodes, disposeSource } from "../packages/scene-core";
import { adjacentMatrix, connectRooms } from "../packages/scene-core/apartment";
import {
  sharedWalls,
  roomSharedSpans,
} from "../packages/scene-core/shared-walls";
import { roomGeometry } from "../packages/scene-core/room-geometry";
import { applyBehaviors } from "../packages/scene-core/behaviors";
import { capsuleClear } from "../packages/scene-core/spatial-index";
const hash = "a".repeat(64);
it("window trim has no overlapping corner faces and glass remains inside the wall", () => {
  const d = newProject(),
    r = add(d);
  const edge = roomTiles(r.roomConfig!).edges.find((e) => e.side === "north")!;
  configureRoom(d.nodes, r.id, {
    ...r.roomConfig!,
    openings: [
      {
        id: "window",
        wall: edge.id,
        kind: "window",
        offset: 1,
        width: 1.2,
        height: 1,
        sill: 1,
        frame: true,
        glass: true,
      },
    ],
  });
  const node = d.nodes.find(
    (n) => n.parentId === r.id && n.surfaceRole === "north",
  )!;
  const result = roomGeometry(r.roomConfig!, node);
  const boxes = result.decorations
    .filter((m) => m.name === "Marco")
    .map((m) => {
      m.matrixAutoUpdate = false;
      m.matrix.fromArray(node.matrix);
      m.updateMatrixWorld(true);
      return new Box3().setFromObject(m);
    });
  expect(boxes).toHaveLength(4);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const overlap = boxes[i]
        .clone()
        .intersect(boxes[j])
        .getSize(new Vector3());
      expect(Math.min(overlap.x, overlap.y, overlap.z)).toBeLessThan(1e-5);
    }
  const glass = result.decorations.find((m) => m.name === "Vidrio")!;
  glass.matrixAutoUpdate = false;
  glass.matrix.fromArray(node.matrix);
  glass.updateMatrixWorld(true);
  const box = new Box3().setFromObject(glass);
  expect(box.getCenter(new Vector3()).z).toBeCloseTo(
    -(r.roomConfig!.depth + r.roomConfig!.thickness) / 2,
    5,
  );
  expect(box.getSize(new Vector3()).z).toBeCloseTo(0.012, 5);
  result.geometry.dispose();
  result.decorations.forEach(disposeSource);
});
it("a corridor with two joined rooms has no invisible solid across its second doorway", () => {
  const d = newProject(),
    hall = add(d),
    living = add(d),
    bedroom = add(d);
  configureRoom(d.nodes, hall.id, {
    ...hall.roomConfig!,
    width: 1.4,
    depth: 9,
  });
  configureRoom(d.nodes, living.id, {
    ...living.roomConfig!,
    width: 5.6,
    depth: 4.4,
  });
  configureRoom(d.nodes, bedroom.id, {
    ...bedroom.roomConfig!,
    width: 4.4,
    depth: 4.2,
  });
  living.matrix = new Matrix4().makeTranslation(-3.65, 0, -2.2).toArray();
  bedroom.matrix = new Matrix4().makeTranslation(-3.05, 0, 2.25).toArray();
  connectRooms(d, hall.id, living.id, 0.95);
  connectRooms(d, hall.id, bedroom.id, 0.95);
  const node = d.nodes.find(
    (n) => n.parentId === hall.id && n.surfaceRole === "west",
  )!;
  const { geometry, decorations } = roomGeometry(
    hall.roomConfig!,
    node,
    roomSharedSpans(sharedWalls(d), hall.id),
  );
  const mesh = new Mesh(geometry, new MeshStandardMaterial());
  mesh.matrixAutoUpdate = false;
  mesh.matrix.fromArray(node.matrix);
  for (let x = -0.5; x >= -1.2; x -= 0.025)
    expect(capsuleClear(mesh, new Vector3(x, 1.65, 2.25), 0, 1.65)).toBe(true);
  expect(capsuleClear(mesh, new Vector3(-0.74, 1.65, 3), 0, 1.65)).toBe(false);
  disposeSource(mesh);
  decorations.forEach(disposeSource);
});
function add(doc: Project) {
  const source = architecturalSource(),
    nodes = importNodes(source, hash),
    room = initializeRoom(nodes, defaultRoom);
  doc.nodes.push(...nodes);
  doc.resources[hash] = { name: "room", bytes: 20 };
  disposeSource(source);
  return room;
}
it("wall identity and a window survive a change in room dimensions", () => {
  const d = newProject(),
    r = add(d),
    edge = roomTiles(r.roomConfig!).edges.find((e) => e.side === "north")!;
  const opening = {
    id: "window",
    wall: edge.id,
    kind: "window" as const,
    offset: 1,
    width: 1.2,
    height: 1,
    sill: 1,
    frame: true,
    glass: true,
  };
  configureRoom(d.nodes, r.id, { ...r.roomConfig!, openings: [opening] });
  configureRoom(d.nodes, r.id, { ...r.roomConfig!, width: 6 });
  expect(
    edgeForOpening(roomTiles(r.roomConfig!).edges, r.roomConfig!.openings![0])
      ?.id,
  ).toBe(edge.id);
  expect(r.roomConfig!.openings![0].offset).toBe(1);
});
it("a shared wall has one physical thickness with two touching halves", () => {
  const d = newProject(),
    a = add(d),
    b = add(d);
  b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
  const walls = sharedWalls(d);
  expect(walls).toHaveLength(1);
  const bounds = [a, b].map((r, i) => {
    const role = i === 0 ? "east" : "west",
      node = d.nodes.find(
        (n) => n.parentId === r.id && n.surfaceRole === role,
      )!;
    const { geometry } = roomGeometry(
      r.roomConfig!,
      node,
      roomSharedSpans(walls, r.id),
    );
    geometry.computeBoundingBox();
    const box = geometry
      .boundingBox!.clone()
      .applyMatrix4(
        new Matrix4()
          .fromArray(r.matrix)
          .multiply(new Matrix4().fromArray(node.matrix)),
      );
    geometry.dispose();
    return box;
  });
  expect(bounds[0].max.x).toBeCloseTo(bounds[1].min.x, 6);
  expect(bounds[1].max.x - bounds[0].min.x).toBeCloseTo(0.15, 6);
});
it("door is a rigid hinged object; closed blocks walking and open gives passage", () => {
  const d = newProject(),
    r = add(d),
    edge = roomTiles(r.roomConfig!).edges.find((e) => e.side === "north")!;
  configureRoom(d.nodes, r.id, {
    ...r.roomConfig!,
    openings: [
      {
        id: "entry",
        wall: edge.id,
        kind: "door",
        offset: 2,
        width: 1,
        height: 2.1,
        sill: 0,
        frame: true,
        glass: false,
        leaf: { enabled: true, angle: 0, hinge: "start", color: "#b0a080" },
      },
    ],
  });
  const pivot = d.nodes.find((n) => n.doorOpening === "entry")!,
    leaf = d.nodes.find((n) => n.parentId === pivot.id)!;
  const world = new Group(),
    group = new Group(),
    mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
  group.userData = {
    atelierId: pivot.id,
    atelierBehavior: pivot.behavior,
    atelierBaseMatrix: pivot.matrix,
  };
  mesh.matrixAutoUpdate = false;
  mesh.matrix.fromArray(leaf.matrix);
  group.add(mesh);
  world.add(group);
  applyBehaviors(world, 0);
  const closed = new Box3().setFromObject(mesh).getCenter(new Vector3());
  closed.y = 1.65;
  expect(capsuleClear(world, closed, 0, 1.65)).toBe(false);
  applyBehaviors(world, 0, new Map([[pivot.id, true]]));
  expect(capsuleClear(world, closed, 0, 1.65)).toBe(true);
  const dimensions = new Box3().setFromObject(mesh).getSize(new Vector3());
  expect(dimensions.z).toBeCloseTo(0.98);
  expect(dimensions.x).toBeCloseTo(0.04);
  configureRoom(d.nodes, r.id, { ...r.roomConfig!, openings: [] });
  expect(d.nodes.some((n) => n.id === pivot.id || n.id === leaf.id)).toBe(
    false,
  );
});
it("copying a room detaches external door links and changes wall identities", () => {
  const d = newProject(),
    a = add(d),
    b = add(d);
  b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
  connectRooms(d, a.id, b.id);
  const ids = duplicateNodes(d, [a.id]);
  const copy = d.nodes.find((n) => n.id === ids[0])!;
  expect(copy.roomConfig!.openings![0].link).toBeUndefined();
  expect(a.roomConfig!.openings![0].link).toBeTruthy();
  expect(copy.roomConfig!.wallRefs![0].id).not.toBe(
    a.roomConfig!.wallRefs![0].id,
  );
});
