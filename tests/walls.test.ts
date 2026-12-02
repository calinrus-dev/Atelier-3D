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
import {
  defaultRoom,
  newProject,
  validateProject,
  type Project,
} from "../packages/document";
import { applyWallOpening } from "../packages/scene-core/wall-openings";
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
it("places a second joinery unit into free space and preserves manual dimensions on reopening", () => {
  const doc = newProject(),
    room = add(doc);
  const door = applyWallOpening(doc, room.id, {
    action: "insert",
    wall: "north",
    kind: "door",
  });
  const win = applyWallOpening(doc, room.id, {
    action: "insert",
    wall: "north",
    kind: "window",
  });
  const get = () =>
    doc.nodes.find((n) => n.id === room.id)!.roomConfig!.openings!;
  const first = get().find((o) => o.id === door)!,
    second = get().find((o) => o.id === win)!;
  expect(first.offset).toBe(2);
  expect(
    second.offset + second.width <= first.offset - 0.04 ||
      second.offset >= first.offset + first.width + 0.04,
  ).toBe(true);
  expect(first.leaf?.enabled).toBe(true);
  expect(second.glass).toBe(true);
  const before = JSON.stringify(doc);
  expect(() =>
    applyWallOpening(doc, room.id, {
      action: "update",
      id: win,
      offset: first.offset,
    }),
  ).toThrow(/solaparse/);
  expect(JSON.stringify(doc)).toBe(before);
  applyWallOpening(doc, room.id, {
    action: "update",
    id: win,
    wall: "south",
    offset: 0.6,
    sill: 1,
    width: 1.25,
    height: 1,
  });
  const reopened = validateProject(JSON.parse(JSON.stringify(doc)));
  expect(
    reopened
      .architecture!.walls.flatMap((w) => w.openings)
      .find((o) => o.id === win),
  ).toMatchObject({
    offset: 0.6,
    sill: 1,
    width: 1.25,
    height: 1,
    glass: true,
  });
});
it("cuts each face of a partial shared wall, keeps the two IDs and removes the single rigid leaf", () => {
  const doc = newProject(),
    a = add(doc),
    b = add(doc);
  b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
  b.matrix[14] += 1;
  const local = (id: string) => doc.nodes.find((n) => n.id === id)!.roomConfig!;
  const door = applyWallOpening(doc, a.id, {
    action: "insert",
    wall: "east",
    kind: "door",
    offset: 1.8,
    width: 0.8,
  });
  const opposite = local(b.id).openings![0];
  expect(opposite.offset).toBeCloseTo(0.8, 6);
  expect(doc.nodes.filter((n) => n.doorOpening)).toHaveLength(1);
  expect(
    doc.architecture!.walls.find((w) => w.faces.length === 2)?.openings,
  ).toHaveLength(1);
  applyWallOpening(doc, b.id, {
    action: "update",
    id: opposite.id,
    offset: 1.1,
    width: 0.9,
  });
  expect(local(a.id).openings![0]).toMatchObject({
    id: door,
    width: 0.9,
    link: opposite.link,
  });
  expect(local(a.id).openings![0].offset).toBeCloseTo(2.1, 6);
  expect(local(b.id).openings![0].id).toBe(opposite.id);
  // Both pieces of masonry must let the same capsule through.
  const shared = sharedWalls(doc);
  const walls = new Group();
  for (const [id, role] of [
    [a.id, "east"],
    [b.id, "west"],
  ] as const) {
    const room = doc.nodes.find((n) => n.id === id)!;
    const node = doc.nodes.find(
      (n) => n.parentId === id && n.surfaceRole === role,
    )!;
    const generated = roomGeometry(
      room.roomConfig!,
      node,
      roomSharedSpans(shared, id),
    );
    const mesh = new Mesh(generated.geometry, new MeshStandardMaterial());
    mesh.matrixAutoUpdate = false;
    mesh.matrix
      .fromArray(room.matrix)
      .multiply(new Matrix4().fromArray(node.matrix));
    walls.add(mesh);
    generated.decorations.forEach(disposeSource);
  }
  walls.updateMatrixWorld(true);
  expect(capsuleClear(walls, new Vector3(2.575, 1.65, 0.55), 0, 1.65)).toBe(
    true,
  );
  expect(capsuleClear(walls, new Vector3(2.575, 1.65, 1.35), 0, 1.65)).toBe(
    false,
  );
  disposeSource(walls);
  const before = JSON.stringify(doc);
  expect(() =>
    applyWallOpening(doc, a.id, { action: "update", id: door, offset: 0.5 }),
  ).toThrow(/un solo tramo/);
  expect(JSON.stringify(doc)).toBe(before);
  applyWallOpening(doc, b.id, { action: "remove", id: opposite.id });
  expect(local(a.id).openings).toHaveLength(0);
  expect(local(b.id).openings).toHaveLength(0);
  expect(doc.nodes.filter((n) => n.doorOpening)).toHaveLength(0);
});
it("rejects locks on the source, the other face or an ancestor without leaving a partial edit", () => {
  const doc = newProject(),
    a = add(doc),
    b = add(doc);
  b.matrix = adjacentMatrix(a, b.roomConfig!, "east");
  const insert = {
    action: "insert",
    wall: "east",
    kind: "window",
    offset: 0.5,
  } as const;
  b.locked = true;
  const before = JSON.stringify(doc);
  expect(() => applyWallOpening(doc, a.id, insert)).toThrow(/bloqueado/);
  expect(JSON.stringify(doc)).toBe(before);
  b.locked = false;
  const id = applyWallOpening(doc, a.id, insert);
  doc.nodes.find((n) => n.id === b.id)!.locked = true;
  expect(() => applyWallOpening(doc, a.id, { action: "remove", id })).toThrow(
    /bloqueado/,
  );
  const group = {
    ...a,
    id: crypto.randomUUID(),
    roomConfig: undefined,
    locked: true,
  };
  doc.nodes.push(group);
  doc.nodes.find((n) => n.id === a.id)!.parentId = group.id;
  expect(() =>
    applyWallOpening(doc, a.id, { action: "update", id, width: 0.8 }),
  ).toThrow(/bloqueado/);
});
it("repairs a legacy one-sided doorway on edit while retaining its referenced leaf pivot", () => {
  const doc = newProject(),
    first = add(doc),
    second = add(doc);
  second.matrix = adjacentMatrix(first, second.roomConfig!, "east");
  // Use the higher ID as the legacy owner. Electing a new owner by ID would drop its original pivot.
  const owner = first.id > second.id ? first : second,
    peer = owner === first ? second : first;
  const wall = owner === first ? "east" : "west";
  configureRoom(doc.nodes, owner.id, {
    ...owner.roomConfig!,
    openings: [
      {
        id: "legacy",
        wall,
        kind: "door",
        offset: 1,
        width: 1,
        height: 2,
        sill: 0,
        frame: true,
        glass: false,
        leaf: { enabled: true, angle: 0, hinge: "start", color: "#c8b99e" },
      },
    ],
  });
  const pivot = doc.nodes.find((n) => n.doorOpening === "legacy")!.id;
  expect(peer.roomConfig!.openings ?? []).toHaveLength(0);
  applyWallOpening(doc, owner.id, {
    action: "update",
    id: "legacy",
    width: 0.9,
  });
  const mirror = doc.nodes.find((n) => n.id === peer.id)!.roomConfig!
    .openings![0];
  expect(mirror).toMatchObject({ width: 0.9, owner: false });
  expect(doc.nodes.find((n) => n.doorOpening === "legacy")!.id).toBe(pivot);
  applyWallOpening(doc, peer.id, {
    action: "update",
    id: mirror.id,
    offset: 1.2,
  });
  expect(doc.nodes.find((n) => n.doorOpening === "legacy")!.id).toBe(pivot);
});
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
