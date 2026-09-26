import { t as uiText } from "../i18n";
import { cloneData } from "../document/clone";
import { Box3, Matrix4, Vector3, type Object3D } from "three";
import {
  type Project,
  type RoomConfig,
  type SceneNode,
  roomConfigSchema,
  validateProject,
} from "../document";
import {
  roomCells,
  roomTiles,
  edgeForOpening,
  validateRoomShape,
  stabilizeWalls,
  type Cell,
} from "../document/spatial";
import { configureRoom } from "./architecture";
const shell = new Set(["floor", "ceiling", "north", "south", "east", "west"]);
function limits(cells: Cell[]) {
  return {
    width:
      Math.max(...cells.map((c) => c.x + c.width)) -
      Math.min(...cells.map((c) => c.x)),
    depth:
      Math.max(...cells.map((c) => c.z + c.depth)) -
      Math.min(...cells.map((c) => c.z)),
  };
}
/** Pure proposal: original document is untouched, including when validation rejects the partition. */
export function divideRoom(
  doc: Project,
  id: string,
  axis: "x" | "z",
  coordinate: number,
  map?: Map<string, Object3D>,
) {
  const result = cloneData(doc),
    room = result.nodes.find((n) => n.id === id),
    config = room?.roomConfig;
  if (!room || !config)
    throw Error(uiText("Elige una estancia con medidas editables."));
  if (!Number.isFinite(coordinate))
    throw Error(uiText("Posición del tabique inválida"));
  if (
    room.parentId ||
    room.matrix.some(
      (v, i) =>
        ![12, 13, 14].includes(i) && Math.abs(v - (i % 5 === 0 ? 1 : 0)) > 1e-5,
    )
  )
    throw Error(
      uiText(
        "Divide una estancia sin giro ni escala global. Los muebles pueden conservar sus transformaciones.",
      ),
    );
  const thickness = config.thickness,
    dimension = axis === "x" ? "width" : "depth",
    low = coordinate - thickness / 2,
    high = coordinate + thickness / 2;
  const halves = [
    roomCells(config).flatMap((c) => {
      const end = Math.min(c[axis] + c[dimension], low);
      return end - c[axis] > 0.01 ? [{ ...c, [dimension]: end - c[axis] }] : [];
    }),
    roomCells(config).flatMap((c) => {
      const start = Math.max(c[axis], high);
      return c[axis] + c[dimension] - start > 0.01
        ? [{ ...c, [axis]: start, [dimension]: c[axis] + c[dimension] - start }]
        : [];
    }),
  ];
  if (halves.some((h) => !h.length))
    throw Error(
      uiText("El tabique debe atravesar el interior de la estancia."),
    );
  const originalEdges = roomTiles(config).edges;
  const configs = halves.map((cells, i) => {
    const next: RoomConfig = {
      ...config,
      ...limits(cells),
      cells,
      wallRefs: undefined,
      openings: [],
      slabOpenings: [],
      walls: [...config.walls],
    };
    next.walls[axis === "x" ? (i === 0 ? 1 : 3) : i === 0 ? 2 : 0] = true;
    const edges = roomTiles(next).edges;
    for (const o of config.openings ?? []) {
      const before = edgeForOpening(originalEdges, o)!;
      const x = before.x + (before.horizontal ? o.offset : 0),
        z = before.z + (before.horizontal ? 0 : o.offset);
      const edge = edges.find(
        (e) =>
          e.side === before.side &&
          Math.abs(e.horizontal ? e.z - z : e.x - x) < 1e-5 &&
          (e.horizontal ? x - e.x : z - e.z) >= -1e-5 &&
          (e.horizontal ? x - e.x : z - e.z) + o.width <= e.length + 1e-5,
      );
      if (edge)
        next.openings!.push({
          ...o,
          wall: edge.id,
          offset: edge.horizontal ? x - edge.x : z - edge.z,
        });
    }
    for (const hole of config.slabOpenings ?? []) {
      const end = hole[axis] + hole[axis === "x" ? "width" : "depth"];
      if (hole[axis] < high && end > low)
        throw Error(
          uiText(
            "El tabique cruzaría un hueco del suelo o techo. Mueve el hueco o el tabique.",
          ),
        );
      if (i === 0 ? end <= low : hole[axis] >= high)
        next.slabOpenings!.push(hole);
    }
    const stable = stabilizeWalls(i === 0 ? config : undefined, next);
    validateRoomShape(stable);
    return roomConfigSchema.parse(stable);
  });
  if (
    configs.reduce((sum, c) => sum + (c.openings?.length ?? 0), 0) !==
    (config.openings?.length ?? 0)
  )
    throw Error(
      uiText(
        "El tabique cortaría una puerta o ventana existente. Ajusta su posición.",
      ),
    );
  const other: SceneNode = {
    ...cloneData(room),
    id: crypto.randomUUID(),
    name: `${room.name} · 2`.slice(0, 180),
    roomConfig: configs[1],
  };
  room.name = `${room.name} · 1`.slice(0, 180);
  room.roomConfig = configs[0];
  const originals = result.nodes.filter(
      (n) => n.parentId === room.id && shell.has(n.surfaceRole ?? ""),
    ),
    copies = originals.map((n) => ({
      ...cloneData(n),
      id: crypto.randomUUID(),
      parentId: other.id,
    }));
  const surfaceIds = new Map(originals.map((n, i) => [n.id, copies[i].id]));
  for (const option of [...result.options].filter((o) =>
    surfaceIds.has(o.nodeId),
  )) {
    const copy = cloneData(option);
    copy.id = crypto.randomUUID();
    copy.nodeId = surfaceIds.get(copy.nodeId)!;
    for (const v of copy.values) {
      v.showNodes = v.showNodes?.map((id) => surfaceIds.get(id) ?? id);
      v.hideNodes = v.hideNodes?.map((id) => surfaceIds.get(id) ?? id);
    }
    result.options.push(copy);
    result.selections[copy.id] = result.selections[option.id] ?? option.initial;
  }
  const originalChildren = result.nodes.filter(
    (n) => n.parentId === room.id && !shell.has(n.surfaceRole ?? ""),
  );
  const inverse = new Matrix4().fromArray(room.matrix).invert();
  for (const n of originalChildren) {
    if (n.doorOpening) {
      if (configs[1].openings?.some((o) => o.id === n.doorOpening))
        n.parentId = other.id;
      continue;
    }
    const object = map?.get(n.id);
    if (!object)
      throw Error(
        uiText(
          "Espera a que se cargue la escena para comprobar el espacio de los muebles.",
        ),
      );
    const box = new Box3().setFromObject(object).applyMatrix4(inverse);
    if (box.min[axis] < high - 0.001 && box.max[axis] > low + 0.001)
      throw Error(
        uiText(
          "El tabique atravesaría «{0}». Mueve la pieza antes de dividir.",
          [n.name],
        ),
      );
    if (box.getCenter(new Vector3())[axis] > coordinate) n.parentId = other.id;
  }
  for (const light of result.lights ?? [])
    if (
      light.roomId === room.id &&
      light.position[axis === "x" ? 0 : 2] > coordinate
    )
      light.roomId = other.id;
  for (const view of result.views ?? [])
    if (
      view.roomId === room.id &&
      view.camera.position[axis === "x" ? 0 : 2] -
        room.matrix[axis === "x" ? 12 : 14] >
        coordinate
    )
      view.roomId = other.id;
  for (const zone of result.zones ?? [])
    if (zone.roomIds.includes(room.id)) zone.roomIds.push(other.id);
  result.nodes.push(other, ...copies);
  configureRoom(result.nodes, room.id, configs[0]);
  configureRoom(result.nodes, other.id, configs[1]);
  return { doc: validateProject(result), roomId: other.id };
}
