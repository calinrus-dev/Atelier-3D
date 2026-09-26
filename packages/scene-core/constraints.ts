import {
  Box3,
  Matrix4,
  Object3D,
  Vector3,
  Mesh,
  type BufferGeometry,
} from "three";
import { OBB } from "three-stdlib";
import type { Project } from "../document";
import {
  architectureIds,
  containingRoom,
  roomRoots,
} from "../document/organization";
import { descendants } from "../document";
import { hasShear } from "./index";
import { meshesOverlap } from "./spatial-index";
import { roomContainsRectangle } from "../document/spatial";
const volume = (a: Box3, b: Box3) => {
  const size = a.clone().intersect(b).getSize(new Vector3());
  return size.x > 0.012 && size.y > 0.012 && size.z > 0.012
    ? size.x * size.y * size.z
    : 0;
};
interface Part {
  box: Box3;
  geometry: BufferGeometry;
  local: Matrix4;
}
interface Shape {
  bounds: Box3;
  parts: {
    bounds: Box3;
    obb: OBB;
    geometry: BufferGeometry;
    matrix: Matrix4;
  }[];
}
function shape(parts: Part[], world: Matrix4): Shape {
  const bounds = new Box3();
  return {
    bounds,
    parts: parts.map((p) => {
      const matrix = world.clone().multiply(p.local),
        box = p.box.clone().applyMatrix4(matrix);
      bounds.union(box);
      const obb = hasShear(matrix)
        ? new OBB().fromBox3(box)
        : new OBB().fromBox3(p.box).applyMatrix4(matrix);
      if (!hasShear(matrix)) {
        // three-stdlib only adds translation to OBB.center. Imported meshes
        // can have an offset geometry origin, which must rotate/scale too.
        p.box.getCenter(obb.center).applyMatrix4(matrix);
        obb.halfSize.set(
          Math.abs(obb.halfSize.x),
          Math.abs(obb.halfSize.y),
          Math.abs(obb.halfSize.z),
        );
      }
      obb.halfSize.subScalar(0.006).max(new Vector3(0.00001, 0.00001, 0.00001));
      return { bounds: box, obb, geometry: p.geometry, matrix };
    }),
  };
}
function overlap(a: Shape, b: Shape) {
  if (!volume(a.bounds, b.bounds)) return 0;
  let result = 0;
  for (const x of a.parts)
    for (const y of b.parts) {
      const v = volume(x.bounds, y.bounds);
      if (
        v &&
        x.obb.intersectsOBB(y.obb) &&
        meshesOverlap(x.geometry, x.matrix, y.geometry, y.matrix)
      )
        result += v;
    }
  return result;
}
/** Cache local mesh bounds and stationary obstacles for one document revision.
 * Validation never mutates the live scene, including an in-progress preview. */
export function createPlacementValidator(
  doc: Project,
  map: Map<string, Object3D>,
) {
  const architecture = architectureIds(doc.nodes),
    rooms = roomRoots(doc.nodes);
  const records = new Map<
    string,
    {
      parts: Part[];
      parent: Matrix4;
      world: Matrix4;
      baseline: Shape;
      visible: boolean;
    }
  >();
  const record = (id: string) => {
    const cached = records.get(id);
    if (cached) return cached;
    const n = doc.nodes.find((n) => n.id === id),
      o = map.get(id);
    if (!o || !n) return;
    o.updateWorldMatrix(true, true);
    const inverse = o.matrixWorld.clone().invert(),
      parts: Part[] = [];
    o.traverse((child) => {
      if (!(child instanceof Mesh) || child.userData.atelierRuntime) return;
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      if (child.geometry.boundingBox)
        parts.push({
          box: child.geometry.boundingBox.clone(),
          geometry: child.geometry,
          local: inverse.clone().multiply(child.matrixWorld),
        });
    });
    const parent = o.parent?.matrixWorld.clone() ?? new Matrix4(),
      world = parent.clone().multiply(new Matrix4().fromArray(n.matrix));
    let visible = true,
      cursor: Object3D | null = o;
    while (cursor) {
      visible &&= cursor.visible;
      cursor = cursor.parent;
    }
    const result = {
      parts,
      parent,
      world,
      baseline: shape(parts, world),
      visible,
    };
    records.set(id, result);
    return result;
  };
  const potential = doc.nodes.filter(
    (n) =>
      !architecture.has(n.id) &&
      !n.roomConfig &&
      (n.catalogId || rooms.some((r) => r.id === n.parentId)),
  );
  // Prepare while all objects still have their authored matrices.
  for (const n of potential) record(n.id);
  return (matrices: Record<string, number[]>, fresh = false) => {
    const moved = doc.nodes.filter(
      (n) => matrices[n.id] && !n.roomConfig && !architecture.has(n.id),
    );
    const affected = new Set(
        moved.flatMap((n) => [...descendants(doc.nodes, n.id)]),
      ),
      ancestors = new Set<string>();
    for (const n of moved) {
      let parent = n.parentId;
      while (parent) {
        ancestors.add(parent);
        parent = doc.nodes.find((p) => p.id === parent)?.parentId ?? null;
      }
    }
    for (const n of moved) {
      const data = record(n.id),
        room = containingRoom(doc.nodes, n.id, rooms),
        config = room?.roomConfig,
        roomObject = room && map.get(room.id);
      if (!data || !config || !roomObject) continue;
      const world = data.parent
        .clone()
        .multiply(new Matrix4().fromArray(matrices[n.id]));
      const local = shape(
        data.parts,
        roomObject.matrixWorld.clone().invert().multiply(world),
      ).bounds;
      const tolerance = 0.012;
      if (
        !roomContainsRectangle(
          config,
          local.min.x,
          local.max.x,
          local.min.z,
          local.max.z,
          tolerance,
        ) ||
        local.min.y < -tolerance ||
        local.max.y > config.height + tolerance
      )
        throw Error(
          "Límite de la estancia · la pieza se detiene en el cerramiento. Desactiva «Límites» para colocar libremente.",
        );
      const current = shape(data.parts, world);
      if (current.bounds.getSize(new Vector3()).y < 0.09) continue;
      for (const other of potential) {
        if (
          affected.has(other.id) ||
          ancestors.has(other.id) ||
          containingRoom(doc.nodes, other.id, rooms)?.id !== room!.id
        )
          continue;
        const target = record(other.id);
        if (
          !target?.visible ||
          target.baseline.bounds.getSize(new Vector3()).y < 0.09
        )
          continue;
        const prior = fresh ? 0 : overlap(data.baseline, target.baseline);
        if (overlap(current, target.baseline) > prior + 0.0001)
          throw Error(
            `La pieza se solapa con «${other.name}». Se conserva el último punto libre.`,
          );
      }
    }
  };
}
export function validatePlacement(
  doc: Project,
  map: Map<string, Object3D>,
  matrices: Record<string, number[]>,
  fresh = false,
) {
  createPlacementValidator(doc, map)(matrices, fresh);
}
