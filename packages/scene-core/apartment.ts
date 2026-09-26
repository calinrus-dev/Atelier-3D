import { t as uiText } from "../i18n";
import { cloneData } from "../document/clone";
import { Matrix4, Vector3 } from "three";
import {
  identity,
  type Project,
  type SceneNode,
  type RoomConfig,
} from "../document";
import {
  roomCells,
  roomTiles,
  edgeForOpening,
  validateRoomShape,
  type Cell,
  type Opening,
  type Side,
} from "../document/spatial";
import { configureRoom } from "./architecture";

function translation(node: SceneNode) {
  const m = node.matrix;
  if (
    node.parentId ||
    m.some(
      (v, i) => ![12, 13, 14].includes(i) && Math.abs(v - identity()[i]) > 1e-5,
    )
  )
    throw Error(
      uiText(
        "Para construir el piso, las estancias deben estar al mismo nivel, sin giro ni escala. Los muebles conservan sus transformaciones.",
      ),
    );
  return new Vector3(m[12], m[13], m[14]);
}
function limits(cells: Cell[]) {
  return {
    minX: Math.min(...cells.map((c) => c.x)),
    maxX: Math.max(...cells.map((c) => c.x + c.width)),
    minZ: Math.min(...cells.map((c) => c.z)),
    maxZ: Math.max(...cells.map((c) => c.z + c.depth)),
  };
}
export function adjacentMatrix(
  anchor: SceneNode,
  config: RoomConfig,
  side: Side,
) {
  const position = translation(anchor),
    c = anchor.roomConfig!;
  const b = limits(roomCells(c));
  const wall = (c.thickness + config.thickness) / 2;
  if (side === "east") position.x += b.maxX + wall + config.width / 2;
  if (side === "west") position.x += b.minX - wall - config.width / 2;
  if (side === "north") position.z += b.minZ - wall - config.depth / 2;
  if (side === "south") position.z += b.maxZ + wall + config.depth / 2;
  return new Matrix4().makeTranslation(position).toArray();
}
export function validateRoomPosition(doc: Project, candidate: SceneNode) {
  const p = translation(candidate);
  for (const other of doc.nodes.filter(
    (n) => n.roomConfig && n.id !== candidate.id,
  )) {
    const q = translation(other);
    if (
      p.y >=
        q.y + other.roomConfig!.height + other.roomConfig!.thickness - 0.001 ||
      q.y >=
        p.y +
          candidate.roomConfig!.height +
          candidate.roomConfig!.thickness -
          0.001
    )
      continue;
    for (const a of roomCells(candidate.roomConfig!))
      for (const b of roomCells(other.roomConfig!)) {
        const dx =
            Math.min(a.x + p.x + a.width, b.x + q.x + b.width) -
            Math.max(a.x + p.x, b.x + q.x),
          dz =
            Math.min(a.z + p.z + a.depth, b.z + q.z + b.depth) -
            Math.max(a.z + p.z, b.z + q.z);
        if (dx > 0.001 && dz > 0.001)
          throw Error(
            uiText(
              "La nueva estancia se solapa con «{0}». Elige otro lado o reduce sus medidas.",
              [other.name],
            ),
          );
      }
  }
}
function sharedEdge(a: SceneNode, b: SceneNode) {
  const pa = translation(a),
    pb = translation(b),
    ca = a.roomConfig!,
    cb = b.roomConfig!;
  if (Math.abs(pa.y - pb.y) > 0.001)
    throw Error(uiText("Las estancias deben estar al mismo nivel"));
  for (const ea of roomTiles(ca).edges)
    for (const eb of roomTiles(cb).edges) {
      if (!(
        (ea.side === "east" && eb.side === "west") ||
        (ea.side === "west" && eb.side === "east") ||
        (ea.side === "north" && eb.side === "south") ||
        (ea.side === "south" && eb.side === "north")
      ))
        continue;
      const horizontal = ea.horizontal,
        aCross = horizontal ? ea.z + pa.z : ea.x + pa.x,
        bCross = horizontal ? eb.z + pb.z : eb.x + pb.x;
      const gap =
        (bCross - aCross) *
        (ea.side === "east" || ea.side === "south" ? 1 : -1);
      const start = Math.max(
          horizontal ? ea.x + pa.x : ea.z + pa.z,
          horizontal ? eb.x + pb.x : eb.z + pb.z,
        ),
        end = Math.min(
          (horizontal ? ea.x + pa.x : ea.z + pa.z) + ea.length,
          (horizontal ? eb.x + pb.x : eb.z + pb.z) + eb.length,
        );
      if (
        gap >= -1e-5 &&
        gap <= Math.max(ca.thickness, cb.thickness) + 0.002 &&
        end - start > 0.5
      )
        return { ea, eb, start, end, gap, aCross, bCross, horizontal, pa, pb };
    }
  return undefined;
}
export function connectRooms(
  doc: Project,
  aId: string,
  bId: string,
  width = 1,
) {
  const a = doc.nodes.find((n) => n.id === aId && n.roomConfig),
    b = doc.nodes.find((n) => n.id === bId && n.roomConfig);
  if (!a || !b || a === b)
    throw Error(uiText("Elige dos estancias diferentes"));
  const join = sharedEdge(a, b);
  if (!join)
    throw Error(uiText("Acerca las estancias hasta que compartan una pared"));
  if (join.end - join.start < width + 0.16)
    throw Error(uiText("La pared común es demasiado corta para esa puerta"));
  const center = (join.start + join.end) / 2,
    link = crypto.randomUUID();
  for (const [node, e, p] of [
    [a, join.ea, join.pa],
    [b, join.eb, join.pb],
  ] as const) {
    const c = cloneData(node.roomConfig!);
    c.openings ??= [];
    c.openings.push({
      id: crypto.randomUUID(),
      wall: e.id,
      link,
      owner: node.id === [a.id, b.id].sort()[0],
      kind: "door",
      offset: center - width / 2 - (join.horizontal ? e.x + p.x : e.z + p.z),
      width,
      height: Math.min(2.1, c.height - 0.1),
      sill: 0,
      frame: true,
      glass: false,
    });
    validateRoomShape(c);
    configureRoom(doc.nodes, node.id, c);
  }
}
export function mergeRooms(doc: Project, ids: string[]) {
  const rooms = [...new Set(ids)].map((id) =>
    doc.nodes.find((n) => n.id === id && n.roomConfig),
  );
  if (rooms.length < 2 || rooms.some((r) => !r))
    throw Error(uiText("Selecciona al menos dos estancias paramétricas"));
  const primary = rooms[0]!,
    p = translation(primary),
    original = cloneData(primary.roomConfig!);
  const valid = rooms as SceneNode[],
    cells: Cell[] = [],
    openings: { o: Opening; x: number; z: number; side: Side }[] = [],
    connected = new Set([primary.id]);
  for (const r of valid) {
    const pos = translation(r),
      c = r.roomConfig!;
    if (
      Math.abs(c.height - original.height) > 0.001 ||
      Math.abs(c.thickness - original.thickness) > 0.001 ||
      Math.abs(pos.y - p.y) > 0.001
    )
      throw Error(
        uiText("Iguala altura y espesor antes de combinar las estancias"),
      );
    cells.push(
      ...roomCells(c).map((cell) => ({
        ...cell,
        x: cell.x + pos.x - p.x,
        z: cell.z + pos.z - p.z,
      })),
    );
    const edges = roomTiles(c).edges;
    for (const o of c.openings ?? []) {
      const e = edgeForOpening(edges, o)!;
      openings.push({
        o,
        x: e.x + pos.x - p.x + (e.horizontal ? o.offset : 0),
        z: e.z + pos.z - p.z + (!e.horizontal ? o.offset : 0),
        side: e.side,
      });
    }
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const a of valid)
      for (const b of valid)
        if (connected.has(a.id) && !connected.has(b.id)) {
          const j = sharedEdge(a, b);
          if (!j) continue;
          connected.add(b.id);
          changed = true;
        }
  }
  // Fill every shared boundary, including cycles (e.g. four rooms in a square).
  // A spanning tree alone leaves artificial slits between already joined rooms.
  for (let i = 0; i < valid.length; i++)
    for (let k = i + 1; k < valid.length; k++) {
      const j = sharedEdge(valid[i], valid[k]);
      if (j && j.gap > 0.001)
        cells.push(
          j.horizontal
            ? {
                x: j.start - p.x,
                z: Math.min(j.aCross, j.bCross) - p.z,
                width: j.end - j.start,
                depth: j.gap,
              }
            : {
                x: Math.min(j.aCross, j.bCross) - p.x,
                z: j.start - p.z,
                width: j.gap,
                depth: j.end - j.start,
              },
        );
    }
  if (connected.size !== valid.length)
    throw Error(
      uiText(
        "Solo puedes combinar estancias contiguas; añade un pasillo para unirlas",
      ),
    );
  const xs = [...new Set(cells.flatMap((c) => [c.x, c.x + c.width]))].sort(
      (a, b) => a - b,
    ),
    zs = [...new Set(cells.flatMap((c) => [c.z, c.z + c.depth]))].sort(
      (a, b) => a - b,
    );
  const contains = (x: number, z: number) =>
    cells.some(
      (c) =>
        x > c.x - 1e-6 &&
        x < c.x + c.width + 1e-6 &&
        z > c.z - 1e-6 &&
        z < c.z + c.depth + 1e-6,
    );
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < zs.length - 1; j++) {
      const x = xs[i],
        z = zs[j],
        width = xs[i + 1] - x,
        depth = zs[j + 1] - z;
      if (
        width <= original.thickness + 0.001 &&
        depth <= original.thickness + 0.001 &&
        !contains(x + width / 2, z + depth / 2) &&
        contains(x - 0.001, z + depth / 2) &&
        contains(x + width + 0.001, z + depth / 2) &&
        contains(x + width / 2, z - 0.001) &&
        contains(x + width / 2, z + depth + 0.001)
      )
        cells.push({ x, z, width, depth });
    }
  if (cells.length > 64)
    throw Error(uiText("Esta estancia supera el límite de 64 celdas"));
  const bounds = limits(cells),
    config = {
      ...original,
      cells,
      width: bounds.maxX - bounds.minX,
      depth: bounds.maxZ - bounds.minZ,
      openings: [] as Opening[],
      slabOpenings: valid.flatMap((r) =>
        (r.roomConfig!.slabOpenings ?? []).map((h) => ({
          ...h,
          x: h.x + r.matrix[12] - p.x,
          z: h.z + r.matrix[14] - p.z,
        })),
      ),
    };
  const edges = roomTiles(config).edges;
  for (const { o, x, z, side } of openings) {
    const e = edges.find(
      (e) =>
        e.side === side &&
        Math.abs(e.horizontal ? e.z - z : e.x - x) < 1e-4 &&
        (e.horizontal ? x - e.x : z - e.z) >= -0.001 &&
        (e.horizontal ? x - e.x : z - e.z) + o.width <= e.length + 0.001,
    );
    if (e)
      config.openings.push({
        ...o,
        wall: e.id,
        offset: e.horizontal ? x - e.x : z - e.z,
      });
  }
  validateRoomShape(config);
  const removed = new Set(
    valid
      .slice(1)
      .flatMap((r) => [
        r.id,
        ...doc.nodes
          .filter(
            (n) =>
              n.parentId === r.id &&
              n.surfaceRole &&
              ["floor", "ceiling", "north", "south", "east", "west"].includes(
                n.surfaceRole,
              ),
          )
          .map((n) => n.id),
      ]),
  );
  for (const r of valid.slice(1)) {
    const offset = translation(r).sub(p),
      transform = new Matrix4().makeTranslation(offset);
    for (const node of doc.nodes.filter(
      (n) => n.parentId === r.id && !removed.has(n.id),
    )) {
      node.parentId = primary.id;
      node.matrix = transform
        .clone()
        .multiply(new Matrix4().fromArray(node.matrix))
        .toArray();
    }
    for (const light of doc.lights ?? [])
      if (light.roomId === r.id) {
        light.roomId = primary.id;
        light.position = new Vector3(...light.position).add(offset).toArray();
        light.target = new Vector3(...light.target).add(offset).toArray();
      }
  }
  // References to removed surfaces are mapped by role; options keep stable IDs.
  const remap = (id: string) => {
    if (!removed.has(id)) return id;
    const old = doc.nodes.find((n) => n.id === id);
    return old?.surfaceRole
      ? doc.nodes.find(
          (n) => n.parentId === primary.id && n.surfaceRole === old.surfaceRole,
        )!.id
      : primary.id;
  };
  for (const o of doc.options) {
    o.nodeId = remap(o.nodeId);
    for (const v of o.values) {
      v.showNodes = v.showNodes?.map(remap);
      v.hideNodes = v.hideNodes?.map(remap);
    }
  }
  for (const shot of doc.film?.shots ?? [])
    if (shot.targetId) shot.targetId = remap(shot.targetId);
  for (const view of doc.views ?? [])
    if (view.roomId && removed.has(view.roomId)) view.roomId = primary.id;
  for (const zone of doc.zones ?? [])
    zone.roomIds = [
      ...new Set(zone.roomIds.map((id) => (removed.has(id) ? primary.id : id))),
    ];
  doc.nodes = doc.nodes.filter((n) => !removed.has(n.id));
  configureRoom(doc.nodes, primary.id, config);
  primary.name = valid
    .map((r) => r.name)
    .join(" + ")
    .slice(0, 180);
  return primary.id;
}
