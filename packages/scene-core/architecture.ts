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
import { roomConfigSchema, type RoomConfig, type SceneNode } from "../document";

import {
  insideRoom,
  validateRoomShape,
  roomTiles,
  roomCells,
  edgeForOpening,
} from "../document/spatial";

export const surfaceNames = {
  floor: "Suelo",
  north: "Pared norte",
  south: "Pared sur",
  east: "Pared este",
  west: "Pared oeste",
  ceiling: "Techo",
  wall: "Pared",
} as const;
export function architecturalSource() {
  const root = new Group();
  root.name = "Estancia";
  for (const [role, name] of Object.entries(surfaceNames)) {
    if (role === "wall") continue;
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
  const c = roomConfigSchema.parse(config),
    root = nodes.find((n) => n.id === rootId);
  if (!root) throw Error("No se encuentra la estancia");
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
  for (const other of nodes.filter((n) => n.id !== rootId && n.roomConfig)) {
    const next = structuredClone(other.roomConfig!);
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
      return [{ ...origin, id: o.id, wall: o.wall, offset: coordinate }];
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
}
export function initializeRoom(nodes: SceneNode[], config: RoomConfig) {
  const root = nodes.find((n) => n.name === "Estancia");
  if (!root) throw Error("Geometría de estancia incompleta");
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
export function wallMatrix(
  start: Vector3,
  end: Vector3,
  height: number,
  thickness: number,
) {
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  if (length < 0.1 || length > 30)
    throw Error("La pared debe medir entre 10 cm y 30 m");
  const angle = -Math.atan2(end.z - start.z, end.x - start.x);
  return new Matrix4().compose(
    new Vector3((start.x + end.x) / 2, height / 2, (start.z + end.z) / 2),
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
    o.visible = o.userData.originalVisibility && !hidden;
  });
}
