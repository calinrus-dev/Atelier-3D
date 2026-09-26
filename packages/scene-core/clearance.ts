import { t as uiText } from "../i18n";
import {
  Box3,
  Matrix3,
  Matrix4,
  Mesh,
  Raycaster,
  Vector3,
  type Object3D,
} from "three";
import type { Project } from "../document";
import { physicalVisible } from "./spatial-index";
import { roomTiles, edgeForOpening } from "../document/spatial";
import {
  architectureIds,
  containingRoom,
  furnitureSelection,
} from "../document/organization";
export interface GeometryClearance {
  sourceId: string;
  targetId: string;
  name: string;
  width: number;
  a: [number, number, number];
  b: [number, number, number];
}
export async function geometryClearances(
  doc: Project,
  root: Object3D,
  minimum: number,
  signal: AbortSignal,
  progress: (fraction: number) => void = () => {},
) {
  if (!Number.isFinite(minimum) || minimum < 0.3 || minimum > 2)
    throw Error(uiText("Usa una referencia entre 0,3 y 2 m."));
  const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
  const architecture = architectureIds(doc.nodes),
    visible = new Set(
      doc.nodes
        .filter((n) => {
          let cursor: typeof n | undefined = n;
          while (cursor) {
            if (!cursor.visible) return false;
            cursor = cursor.parentId ? nodeMap.get(cursor.parentId) : undefined;
          }
          return true;
        })
        .map((n) => n.id),
    );
  const objects = new Map<string, Object3D>();
  root.traverse((o) => {
    if (o.userData.atelierId) objects.set(o.userData.atelierId, o);
  });
  const surfaces: Mesh[] = [],
    pieces = new Map<string, Mesh[]>();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (
      !(o instanceof Mesh) ||
      o.userData.atelierRuntime ||
      !visible.has(o.userData.atelierId) ||
      !physicalVisible(o)
    )
      return;
    const node = doc.nodes.find((n) => n.id === o.userData.atelierId);
    if (node?.surfaceRole === "floor" || node?.surfaceRole === "ceiling")
      return;
    surfaces.push(o);
    if (architecture.has(o.userData.atelierId)) return;
    const id = furnitureSelection(doc.nodes, o.userData.atelierId)!;
    if (!pieces.has(id)) pieces.set(id, []);
    pieces.get(id)!.push(o);
  });
  if (pieces.size > 500)
    throw Error(
      uiText(
        "Analiza una escena de hasta 500 piezas; oculta las zonas que no estés revisando.",
      ),
    );
  const results = new Map<string, GeometryClearance>(),
    ray = new Raycaster();
  let processed = 0;
  for (const [id, meshes] of pieces) {
    signal.throwIfAborted();
    const box = new Box3();
    for (const m of meshes) box.union(new Box3().setFromObject(m));
    const center = box.getCenter(new Vector3()),
      room = containingRoom(doc.nodes, id);
    const roomRoot = room && objects.get(room.id);
    let baseY = 0;
    if (roomRoot) baseY = roomRoot.getWorldPosition(new Vector3()).y;
    const others = surfaces.filter((m) => !meshes.includes(m));
    for (const axis of ["x", "z"] as const)
      for (const sign of [-1, 1])
        for (const fraction of [0.2, 0.5, 0.8])
          for (const height of [0.65, 0.9, 1.1]) {
            const y = baseY + height;
            if (y < box.min.y || y > box.max.y) continue;
            const side = axis === "x" ? "z" : "x",
              direction = new Vector3();
            direction[axis] = sign;
            const origin = center.clone();
            origin.y = y;
            origin[axis] =
              (sign > 0 ? box.max[axis] : box.min[axis]) + sign * 0.02;
            origin[side] =
              box.min[side] + (box.max[side] - box.min[side]) * fraction;
            ray.set(origin, direction.clone().negate());
            ray.near = 0;
            ray.far = box.max[axis] - box.min[axis] + 0.05;
            const own = ray.intersectObjects(meshes, false)[0];
            if (!own) continue;
            ray.set(
              own.point.clone().addScaledVector(direction, 0.002),
              direction,
            );
            ray.far = minimum;
            const hit = ray
              .intersectObjects(others, false)
              .find(
                (h) =>
                  h.face &&
                  Math.abs(
                    h.face.normal
                      .clone()
                      .applyMatrix3(
                        new Matrix3().getNormalMatrix(h.object.matrixWorld),
                      )
                      .normalize().y,
                  ) < 0.6,
              );
            if (!hit) continue;
            const width = hit.point.distanceTo(own.point);
            if (width < 0.04 || width >= minimum) continue;
            const targetId = furnitureSelection(
              doc.nodes,
              hit.object.userData.atelierId,
            )!;
            const key = [id, targetId].sort().join("|");
            if (results.has(key) && results.get(key)!.width <= width) continue;
            results.set(key, {
              sourceId: id,
              targetId,
              name: uiText("{0} ↔ {1}", [
                doc.nodes.find((n) => n.id === id)?.name ?? "Pieza",
                doc.nodes.find((n) => n.id === targetId)?.name ?? "Superficie",
              ]),
              width,
              a: own.point.toArray(),
              b: hit.point.toArray(),
            });
          }
    progress(++processed / pieces.size);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return [...results.values()].sort((a, b) => a.width - b.width);
}
export function clearanceWarnings(doc: Project, minimum = 0.8) {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const world = (id: string): Matrix4 => {
    const n = nodes.get(id)!;
    const m = new Matrix4().fromArray(n.matrix);
    return n.parentId ? world(n.parentId).multiply(m) : m;
  };
  const warnings: { room: string; name: string; width: number }[] = [],
    links = new Set<string>();
  for (const n of doc.nodes) {
    if (!n.roomConfig) continue;
    const r = n.roomConfig,
      edges = roomTiles(r).edges,
      m = world(n.id);
    for (const o of r.openings ?? []) {
      if (o.kind === "window" || (o.link && links.has(o.link))) continue;
      if (o.link) links.add(o.link);
      const e = edgeForOpening(edges, o);
      if (!e) continue;
      const width =
        o.width *
        new Vector3().setFromMatrixColumn(m, e.horizontal ? 0 : 2).length();
      if (width < minimum - 1e-6)
        warnings.push({
          room: n.id,
          name: uiText("{0} · {1}", [
            n.name,
            o.kind === "door" ? "Puerta" : "Paso",
          ]),
          width,
        });
    }
  }
  return warnings;
}
