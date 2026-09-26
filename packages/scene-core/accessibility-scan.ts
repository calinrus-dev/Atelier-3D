import { t as uiText } from "../i18n";
import { Box3, Matrix4, Mesh, Vector3, type Object3D } from "three";
import type { Project } from "../document";
import {
  capsuleClear,
  meshesOverlap,
  physicalVisible,
  supportBelow,
  visibleSolid,
} from "./spatial-index";
import { behaviorMatrix } from "./behaviors";
export interface PassageMap {
  floor: number;
  step: number;
  left: number;
  top: number;
  width: number;
  depth: number;
  cells: number[];
  regions: number;
  freeArea: number;
}
export async function passageMap(
  root: Object3D,
  floor: number,
  width: number,
  signal: AbortSignal,
  progress: (n: number) => void = () => {},
): Promise<PassageMap> {
  if (!Number.isFinite(floor) || width < 0.3 || width > 2)
    throw Error(uiText("Medidas de paso inválidas."));
  root = root.clone(true);
  root.updateMatrixWorld(true);
  const floors: Mesh[] = [],
    bounds = new Box3();
  root.traverse((o) => {
    if (
      o instanceof Mesh &&
      o.userData.surfaceRole === "floor" &&
      physicalVisible(o)
    ) {
      const b = new Box3().setFromObject(o);
      if (b.max.y >= floor - 0.2 && b.min.y <= floor + 0.2) {
        floors.push(o);
        bounds.union(b);
      }
    }
  });
  if (bounds.isEmpty())
    throw Error(uiText("No se ha identificado un suelo en esta planta."));
  const step = 0.15,
    cols = Math.ceil((bounds.max.x - bounds.min.x) / step),
    rows = Math.ceil((bounds.max.z - bounds.min.z) / step);
  if (cols * rows > 40000)
    throw Error(
      uiText(
        "La planta supera el límite de 40.000 muestras. Oculta otras zonas o analiza una planta más pequeña.",
      ),
    );
  const cells = new Array<number>(cols * rows).fill(-1),
    radius = width / 2;
  for (let z = 0; z < rows; z++) {
    signal.throwIfAborted();
    for (let x = 0; x < cols; x++) {
      const point = new Vector3(
          bounds.min.x + (x + 0.5) * step,
          floor + 0.2,
          bounds.min.z + (z + 0.5) * step,
        ),
        hit = supportBelow(floors, point, 0.4);
      if (!hit) continue;
      const support = [
        [-radius, 0],
        [radius, 0],
        [0, -radius],
        [0, radius],
      ].every(([dx, dz]) => {
        const p = supportBelow(
          floors,
          point.clone().add(new Vector3(dx, 0, dz)),
          0.4,
        );
        return p && Math.abs(p.y - hit.y) < 0.04;
      });
      cells[z * cols + x] =
        support &&
        capsuleClear(
          root,
          hit.clone().add(new Vector3(0, 1.75, 0)),
          hit.y,
          1.75 + 0.08 - radius,
          radius,
        )
          ? 0
          : -2;
    }
    progress(((z + 1) / rows) * 0.9);
    if (z % 3 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  let regions = 0,
    free = 0;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== 0) continue;
    regions++;
    const queue = [i];
    cells[i] = regions;
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const at = queue[cursor],
        x = at % cols,
        y = Math.floor(at / cols);
      free++;
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ])
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
          const j = ny * cols + nx;
          if (cells[j] === 0) {
            cells[j] = regions;
            queue.push(j);
          }
        }
    }
  }
  signal.throwIfAborted();
  progress(1);
  return {
    floor,
    step,
    left: bounds.min.x,
    top: bounds.min.z,
    width: cols,
    depth: rows,
    cells,
    regions,
    freeArea: free * step * step,
  };
}
export interface OpeningCollision {
  id: string;
  name: string;
  targetId: string;
  targetName: string;
  fraction: number;
}
export async function openingCollisions(
  doc: Project,
  root: Object3D,
  signal: AbortSignal,
): Promise<OpeningCollision[]> {
  root = root.clone(true);
  root.updateMatrixWorld(true);
  const objects = new Map<string, Object3D>(),
    solids: Mesh[] = [];
  root.traverse((o) => {
    if (o.userData.atelierId) objects.set(o.userData.atelierId, o);
    if (o instanceof Mesh && visibleSolid(o)) solids.push(o);
  });
  const result: OpeningCollision[] = [];
  for (const node of doc.nodes) {
    signal.throwIfAborted();
    const b = node.behavior,
      o = objects.get(node.id);
    if (
      !b?.enabled ||
      !["hinge", "slide"].includes(b.kind) ||
      !o ||
      !physicalVisible(o)
    )
      continue;
    const moving: Mesh[] = [];
    o.traverse((m) => {
      if (m instanceof Mesh && physicalVisible(m)) moving.push(m);
    });
    const inverse = o.matrixWorld.clone().invert(),
      baseParent = o.parent?.matrixWorld ?? new Matrix4(),
      found = new Set<string>();
    const steps =
      b.kind === "slide"
        ? Math.min(500, Math.max(1, Math.ceil(Math.abs(b.amount) / 0.02)))
        : Math.max(1, Math.ceil(Math.abs(b.amount) / 2));
    for (let i = 0; i <= steps; i++) {
      signal.throwIfAborted();
      const world = baseParent
        .clone()
        .multiply(behaviorMatrix(node.matrix, b, 0, true, i / steps));
      for (const mesh of moving) {
        const matrix = world
            .clone()
            .multiply(inverse.clone().multiply(mesh.matrixWorld)),
          bounds = (
            mesh.geometry.boundingBox ??
            (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!)
          )
            .clone()
            .applyMatrix4(matrix);
        for (const other of solids) {
          if (
            moving.includes(other) ||
            found.has(other.uuid) ||
            !bounds.intersectsBox(new Box3().setFromObject(other))
          )
            continue;
          if (
            meshesOverlap(
              mesh.geometry,
              matrix,
              other.geometry,
              other.matrixWorld,
            )
          ) {
            found.add(other.uuid);
            const id = other.userData.atelierId;
            result.push({
              id: node.id,
              name: node.name,
              targetId: id,
              targetName:
                doc.nodes.find((n) => n.id === id)?.name ?? other.name,
              fraction: i / steps,
            });
          }
        }
      }
      if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  }
  return result;
}
