import { t as uiText } from "../i18n";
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
import {
  meshesOverlap,
  physicalVisible,
  inheritedPhysics,
  supportBelow,
} from "./spatial-index";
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
  shell: boolean;
}
interface Shape {
  bounds: Box3;
  parts: {
    bounds: Box3;
    obb: OBB;
    geometry: BufferGeometry;
    matrix: Matrix4;
    shell: boolean;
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
      return { bounds: box, obb, geometry: p.geometry, matrix, shell: p.shell };
    }),
  };
}
function insetSolid(geometry: BufferGeometry, matrix: Matrix4) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = box.getSize(new Vector3()),
    center = box.getCenter(new Vector3()),
    scale = new Vector3().setFromMatrixScale(matrix);
  const inset = new Vector3(
    ...["x", "y", "z"].map((axis) =>
      Math.max(
        0.001,
        1 -
          0.012 /
            Math.max(0.012, size[axis as "x"] * Math.abs(scale[axis as "x"])),
      ),
    ),
  );
  return matrix
    .clone()
    .multiply(new Matrix4().makeTranslation(center.x, center.y, center.z))
    .multiply(new Matrix4().makeScale(inset.x, inset.y, inset.z))
    .multiply(new Matrix4().makeTranslation(-center.x, -center.y, -center.z));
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
        meshesOverlap(
          x.geometry,
          y.shell && !x.shell ? insetSolid(x.geometry, x.matrix) : x.matrix,
          y.geometry,
          x.shell && !y.shell ? insetSolid(y.geometry, y.matrix) : y.matrix,
          !x.shell && !y.shell,
        )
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
      if (!(child instanceof Mesh) || !physicalVisible(child)) return;
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      if (child.geometry.boundingBox)
        parts.push({
          box: child.geometry.boundingBox.clone(),
          geometry: child.geometry,
          local: inverse.clone().multiply(child.matrixWorld),
          shell: inheritedPhysics(child, "collisionMode") === "surface",
        });
    });
    const parent = o.parent?.matrixWorld.clone() ?? new Matrix4(),
      world = parent.clone().multiply(new Matrix4().fromArray(n.matrix));
    let visible = true,
      cursor: Object3D | null = o;
    while (cursor) {
      visible &&= cursor.userData.atelierPhysicalVisible ?? cursor.visible;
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
  const importedFloors = new Map<string, Mesh[]>();
  for (const room of rooms) {
    if (room.roomConfig) continue;
    const floors: Mesh[] = [];
    map.get(room.id)?.traverse((o) => {
      if (
        o instanceof Mesh &&
        physicalVisible(o) &&
        (o.userData.surfaceRole === "floor" ||
          inheritedPhysics(o, "walkable") === true)
      )
        floors.push(o);
    });
    importedFloors.set(room.id, floors);
  }
  const potential = doc.nodes.filter(
    (n) =>
      (!architecture.has(n.id) ||
        rooms.some((r) => !r.roomConfig && n.parentId === r.id) ||
        ["wall", "door"].includes(n.surfaceRole ?? "")) &&
      !n.roomConfig &&
      (n.catalogId ||
        ["wall", "door"].includes(n.surfaceRole ?? "") ||
        rooms.some((r) => r.id === n.parentId)),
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
      if (!data) continue;
      const world = data.parent
        .clone()
        .multiply(new Matrix4().fromArray(matrices[n.id]));
      if (config && roomObject) {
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
            uiText(
              "Límite de la estancia · la pieza debe quedar completamente dentro del cerramiento.",
            ),
          );
      }
      const current = shape(data.parts, world);
      if (!config && room && roomObject) {
        // A generic imported group is not an architectural enclosure. Only
        // authored floor/shell geometry defines its limits, never its furniture.
        const floors = (importedFloors.get(room.id) ?? []).filter(
          (o) => !affected.has(o.userData.atelierId),
        );
        const enclosure: Mesh[] = [];
        roomObject.traverse((o) => {
          if (
            o instanceof Mesh &&
            physicalVisible(o) &&
            !affected.has(o.userData.atelierId) &&
            (o.userData.surfaceRole ||
              inheritedPhysics(o, "collisionMode") === "surface")
          )
            enclosure.push(o);
        });
        const envelope = new Box3();
        for (const mesh of [...floors, ...enclosure])
          envelope.union(new Box3().setFromObject(mesh));
        if (!envelope.isEmpty()) {
          // A floor-only import constrains the footprint, not furniture height.
          if (
            !enclosure.some(
              (o) =>
                inheritedPhysics(o, "collisionMode") === "surface" ||
                ["wall", "ceiling", "north", "south", "east", "west"].includes(
                  o.userData.surfaceRole,
                ),
            )
          ) {
            envelope.min.y = -Infinity;
            envelope.max.y = Infinity;
          }
          if (!envelope.expandByScalar(0.012).containsBox(current.bounds))
            throw Error(
              uiText(
                "Límite de la estancia importada · la pieza debe permanecer dentro.",
              ),
            );
        }
        if (floors.length) {
          const bounds = current.bounds,
            width = bounds.max.x - bounds.min.x,
            depth = bounds.max.z - bounds.min.z;
          const nx = Math.max(1, Math.min(40, Math.ceil(width / 0.25))),
            nz = Math.max(1, Math.min(40, Math.ceil(depth / 0.25)));
          for (let ix = 0; ix <= nx; ix++)
            for (let iz = 0; iz <= nz; iz++) {
              const x =
                  bounds.min.x + 0.008 + (Math.max(0, width - 0.016) * ix) / nx,
                z =
                  bounds.min.z + 0.008 + (Math.max(0, depth - 0.016) * iz) / nz;
              if (
                !supportBelow(
                  floors,
                  new Vector3(x, bounds.min.y + 0.03, z),
                  Math.max(
                    0.08,
                    Number.isFinite(envelope.min.y)
                      ? bounds.min.y - envelope.min.y + 0.1
                      : 100,
                  ),
                )
              )
                throw Error(
                  uiText(
                    "La pieza debe quedar completamente sobre el suelo de la estancia.",
                  ),
                );
            }
        }
      }
      if (current.bounds.getSize(new Vector3()).y < 0.09) continue;
      for (const other of potential) {
        if (
          affected.has(other.id) ||
          ancestors.has(other.id) ||
          containingRoom(doc.nodes, other.id, rooms)?.id !== room?.id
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
            uiText(
              "La pieza se solapa con «{0}». Se conserva el último punto libre.",
              [other.name],
            ),
          );
      }
    }
    for (let i = 0; i < moved.length; i++)
      for (let j = i + 1; j < moved.length; j++) {
        const a = moved[i],
          b = moved[j];
        if (
          descendants(doc.nodes, a.id).has(b.id) ||
          descendants(doc.nodes, b.id).has(a.id)
        )
          continue;
        const ar = record(a.id),
          br = record(b.id);
        if (!ar || !br) continue;
        const at = shape(
          ar.parts,
          ar.parent.clone().multiply(new Matrix4().fromArray(matrices[a.id])),
        );
        const bt = shape(
          br.parts,
          br.parent.clone().multiply(new Matrix4().fromArray(matrices[b.id])),
        );
        const prior = fresh ? 0 : overlap(ar.baseline, br.baseline);
        if (overlap(at, bt) > prior + 0.0001)
          throw Error(
            uiText("«{0}» y «{1}» se solapan entre sí.", [a.name, b.name]),
          );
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
