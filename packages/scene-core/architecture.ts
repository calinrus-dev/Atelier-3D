import { t as uiText } from "../i18n";
import { cloneData } from "../document/clone";
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Matrix4,
  Quaternion,
  Vector3,
  type Object3D,
} from "three";
import { defaultBehavior } from "../document/behavior";
import {
  descendants,
  roomConfigSchema,
  type RoomConfig,
  type SceneNode,
} from "../document";

import {
  insideRoom,
  validateRoomShape,
  roomTiles,
  roomCells,
  edgeForOpening,
  stabilizeWalls,
} from "../document/spatial";

export const surfaceNames = {
  floor: uiText("Suelo"),
  north: uiText("Pared norte"),
  south: uiText("Pared sur"),
  east: uiText("Pared este"),
  west: uiText("Pared oeste"),
  ceiling: uiText("Techo"),
  wall: uiText("Pared"),
  door: uiText("Puerta"),
  stairs: uiText("Escalera"),
} as const;
export function architecturalSource() {
  const root = new Group();
  root.name = "Estancia";
  for (const [role, name] of Object.entries(surfaceNames)) {
    if (role === "wall" || role === "door" || role === "stairs") continue;
    const mesh = new Mesh(
      new BoxGeometry(1, 1, 1),
      new MeshStandardMaterial({
        color: role === "floor" ? "#c9ae86" : "#e8e5de",
        roughness: 0.82,
      }),
    );
    mesh.name = name;
    root.add(mesh);
  }
  return root;
}
export function configureRoom(
  nodes: SceneNode[],
  rootId: string,
  config: RoomConfig,
) {
  const root = nodes.find((n) => n.id === rootId);
  const c = roomConfigSchema.parse(stabilizeWalls(root?.roomConfig, config));
  if (!root) throw Error(uiText("No se encuentra la estancia"));
  validateRoomShape(c);
  const oldHeight = root.roomConfig?.height;
  const previous = root.roomConfig;
  root.roomConfig = c;
  // A connecting doorway is one edit, mirrored to the neighbouring room.
  const links = new Set(
    [...(previous?.openings ?? []), ...(c.openings ?? [])].flatMap((o) =>
      o.link ? [o.link] : [],
    ),
  );
  for (const other of nodes.filter(
    (n) =>
      n.id !== rootId &&
      n.roomConfig?.openings?.some((o) => o.link && links.has(o.link)),
  )) {
    const next = cloneData(other.roomConfig!);
    next.openings = next.openings?.flatMap((o) => {
      if (!o.link || !links.has(o.link)) return [o];
      const origin = c.openings?.find((v) => v.link === o.link);
      if (!origin) return [];
      const edge = edgeForOpening(roomTiles(c).edges, origin)!;
      const destination = edgeForOpening(roomTiles(next).edges, o)!;
      const coordinate = edge.horizontal
        ? edge.x +
          origin.offset +
          root.matrix[12] -
          other.matrix[12] -
          destination.x
        : edge.z +
          origin.offset +
          root.matrix[14] -
          other.matrix[14] -
          destination.z;
      return [
        {
          ...origin,
          id: o.id,
          wall: o.wall,
          offset: coordinate,
          owner: o.owner,
        },
      ];
    });
    validateRoomShape(next);
    other.roomConfig = next;
  }
  if (oldHeight !== undefined && oldHeight !== c.height)
    for (const n of nodes.filter(
      (n) => n.parentId === rootId && n.support === "ceiling",
    ))
      n.matrix[13] += c.height - oldHeight;
  const w = c.width,
    d = c.depth,
    h = c.height,
    t = c.thickness;
  const definitions: Record<
    string,
    { size: number[]; position: number[]; visible: boolean }
  > = {
    floor: {
      size: [w + 2 * t, 0.12, d + 2 * t],
      position: [0, -0.06, 0],
      visible: true,
    },
    north: {
      size: [w + 2 * t, h, t],
      position: [0, h / 2, -(d + t) / 2],
      visible: c.walls[0],
    },
    east: {
      size: [t, h, d],
      position: [(w + t) / 2, h / 2, 0],
      visible: c.walls[1],
    },
    south: {
      size: [w + 2 * t, h, t],
      position: [0, h / 2, (d + t) / 2],
      visible: c.walls[2],
    },
    west: {
      size: [t, h, d],
      position: [-(w + t) / 2, h / 2, 0],
      visible: c.walls[3],
    },
    ceiling: {
      size: [w + 2 * t, t, d + 2 * t],
      position: [0, h + t / 2, 0],
      visible: c.ceiling,
    },
  };
  for (const n of nodes.filter((n) => n.parentId === rootId && n.surfaceRole)) {
    const def = definitions[n.surfaceRole!];
    if (!def) continue;
    n.matrix = new Matrix4()
      .compose(
        new Vector3(...def.position),
        new Quaternion(),
        new Vector3(...def.size),
      )
      .toArray();
    n.visible = def.visible;
  }
  const checked = new Set<string>();
  for (const r of nodes.filter((n) => n.roomConfig))
    for (const o of r.roomConfig!.openings ?? []) {
      if (!o.link || checked.has(o.link)) continue;
      checked.add(o.link);
      const other = nodes.find(
        (n) =>
          n.id !== r.id &&
          n.roomConfig?.openings?.some((p) => p.link === o.link),
      );
      if (!other) continue;
      const otherOpening = other.roomConfig!.openings!.find(
        (p) => p.link === o.link,
      )!;
      const a = edgeForOpening(roomTiles(r.roomConfig!).edges, o),
        b = edgeForOpening(roomTiles(other.roomConfig!).edges, otherOpening);
      if (!a || !b)
        throw Error(
          uiText("La conexión ha perdido su pared. Revisa los huecos."),
        );
      const axis = a.horizontal ? 14 : 12,
        ac = (a.horizontal ? a.z : a.x) + r.matrix[axis],
        bc = (b.horizontal ? b.z : b.x) + other.matrix[axis];
      const gap = (bc - ac) * (["east", "south"].includes(a.side) ? 1 : -1);
      if (
        Math.abs(r.matrix[13] - other.matrix[13]) > 0.001 ||
        gap < -0.002 ||
        gap >
          Math.max(r.roomConfig!.thickness, other.roomConfig!.thickness) + 0.002
      )
        throw Error(
          uiText(
            "Esta medida separaría una puerta conectada. Quita la conexión antes de cambiar ese cerramiento.",
          ),
        );
    }
  synchronizeDoors(nodes);
}
export function initializeRoom(nodes: SceneNode[], config: RoomConfig) {
  const root = nodes.find((n) => n.name === "Estancia");
  if (!root) throw Error(uiText("Geometría de estancia incompleta"));
  const outer = nodes.find((n) => n.id === root.parentId);
  // Remove the importer-only wrapper while preserving the actual parametric root.
  root.parentId = null;
  if (outer) nodes.splice(nodes.indexOf(outer), 1);
  for (const n of nodes.filter((n) => n.parentId === root.id)) {
    n.surfaceRole = Object.entries(surfaceNames).find(
      ([, name]) => name === n.name,
    )?.[0] as SceneNode["surfaceRole"];
    n.locked = true;
    n.materials = {
      0: {
        surface: n.surfaceRole === "floor" ? "parquet" : "paint",
        color: n.surfaceRole === "floor" ? "#c9ae86" : "#e8e5de",
        tileSize: 1,
        roughness: 0.82,
      },
    };
  }
  configureRoom(nodes, root.id, config);
  return root;
}
/** Door pivots remain unscaled; the separate leaf keeps rigid rotation at real dimensions. */
function synchronizeDoors(nodes: SceneNode[]) {
  const desired = new Set<string>();
  for (const room of nodes.filter((n) => n.roomConfig)) {
    const config = room.roomConfig!,
      edges = roomTiles(config).edges;
    const source = nodes.find(
      (n) => n.parentId === room.id && n.surfaceRole === "north",
    );
    if (!source) continue;
    for (const [index, o] of (config.openings ?? []).entries()) {
      if (o.kind !== "door" || !o.leaf?.enabled || o.owner === false) continue;
      const e = edgeForOpening(edges, o);
      if (!e) continue;
      let pivot = nodes.find(
        (n) => n.parentId === room.id && n.doorOpening === o.id,
      );
      const id = pivot?.id ?? crypto.randomUUID();
      desired.add(id);
      const start = o.leaf.hinge === "start",
        outward = ["north", "west"].includes(e.side) ? -1 : 1;
      const u = o.offset + (start ? 0 : o.width),
        sign = start ? 1 : -1;
      const position = e.horizontal
        ? new Vector3(e.x + u, 0, e.z + (outward * config.thickness) / 2)
        : new Vector3(e.x + (outward * config.thickness) / 2, 0, e.z + u);
      const rotation = e.horizontal ? 0 : -Math.PI / 2;
      const data: SceneNode = {
        id,
        parentId: room.id,
        name: uiText("Puerta {0}", [index + 1]),
        asset: room.asset,
        path: room.path,
        matrix: new Matrix4()
          .compose(
            position,
            new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rotation),
            new Vector3(1, 1, 1),
          )
          .toArray(),
        visible: true,
        published: room.published,
        locked: true,
        materials: {},
        surfaceRole: "door",
        doorOpening: o.id,
        behavior: {
          ...defaultBehavior,
          amount: o.leaf.angle || 90,
          active: Math.abs(o.leaf.angle) > 0.001,
          pivot: [0, 0, 0],
        },
      };
      if (pivot) Object.assign(pivot, data);
      else {
        pivot = data;
        nodes.push(pivot);
      }
      let leaf = nodes.find((n) => n.parentId === id);
      const leafData: SceneNode = {
        id: leaf?.id ?? crypto.randomUUID(),
        parentId: id,
        name: uiText("Hoja"),
        asset: source.asset,
        path: source.path,
        matrix: new Matrix4()
          .compose(
            new Vector3((sign * o.width) / 2, o.height / 2, 0),
            new Quaternion(),
            new Vector3(o.width - 0.02, o.height - 0.02, 0.04),
          )
          .toArray(),
        visible: true,
        published: room.published,
        locked: true,
        materials: {
          0: { surface: "paint", color: o.leaf.color, roughness: 0.6 },
        },
      };
      if (leaf) Object.assign(leaf, leafData);
      else {
        leaf = leafData;
        nodes.push(leaf);
      }
    }
  }
  const removed = new Set(
    nodes
      .filter((n) => n.doorOpening && !desired.has(n.id))
      .flatMap((n) => [...descendants(nodes, n.id)]),
  );
  for (let i = nodes.length - 1; i >= 0; i--)
    if (removed.has(nodes[i].id)) nodes.splice(i, 1);
}
export function wallMatrix(
  start: Vector3,
  end: Vector3,
  height: number,
  thickness: number,
) {
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  if (length < 0.1 || length > 30)
    throw Error(uiText("La pared debe medir entre 10 cm y 30 m"));
  const angle = -Math.atan2(end.z - start.z, end.x - start.x);
  return new Matrix4().compose(
    new Vector3(
      (start.x + end.x) / 2,
      start.y + height / 2,
      (start.z + end.z) / 2,
    ),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle),
    new Vector3(length, height, thickness),
  );
}
export function architectureCutaway(
  root: Object3D,
  cameraPosition: Vector3,
  enabled: boolean,
) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const role = o.userData.surfaceRole,
      config = o.parent?.userData.roomConfig as RoomConfig | undefined;
    if (!config || !role || role === "floor" || role === "wall") return;
    if (o.userData.originalVisibility === undefined)
      o.userData.originalVisibility = o.visible;
    const p = o.parent!.worldToLocal(cameraPosition.clone());
    const cells = roomCells(config),
      minX = Math.min(...cells.map((c) => c.x)),
      maxX = Math.max(...cells.map((c) => c.x + c.width)),
      minZ = Math.min(...cells.map((c) => c.z)),
      maxZ = Math.max(...cells.map((c) => c.z + c.depth));
    const outside = !insideRoom(config, p.x, p.z) || p.y > config.height;
    const hidden =
      enabled &&
      outside &&
      (role === "ceiling" ||
        (role === "north" && p.z < minZ) ||
        (role === "south" && p.z > maxZ) ||
        (role === "east" && p.x > maxX) ||
        (role === "west" && p.x < minX));
    o.visible =
      (o.userData.atelierPhysicalVisible ?? o.userData.originalVisibility) &&
      !hidden;
  });
}

/** Fix the open architecture for a whole camera segment, retaining physical visibility. */
export function stableCutawayMask(
  root: Object3D,
  positions: readonly Vector3[],
) {
  const visibility = new Map<Object3D, boolean>(),
    mask = new Set<Object3D>();
  root.traverse((o) => visibility.set(o, o.visible));
  try {
    for (const position of positions) {
      architectureCutaway(root, position, true);
      root.traverse((o) => {
        if (
          o.userData.surfaceRole &&
          (o.userData.atelierPhysicalVisible ??
            o.userData.originalVisibility) &&
          !o.visible
        )
          mask.add(o);
      });
    }
  } finally {
    visibility.forEach((visible, object) => {
      object.visible = visible;
    });
  }
  return mask;
}
