import { Box3, Mesh, Vector3, type Object3D } from "three";
import { physicalVisible } from "./spatial-index";
export interface FloorPlanPatch {
  id: string;
  name: string;
  points: Vector3[];
  patches?: Vector3[][];
}
/** Project the actual horizontal triangles, preserving concavity and stairwell holes. */
export function importedFloorPlan(
  root: Object3D,
  excluded: Set<string>,
): FloorPlanPatch[] {
  root.updateMatrixWorld(true);
  const result: FloorPlanPatch[] = [];
  root.traverse((o) => {
    if (
      !(o instanceof Mesh) ||
      !physicalVisible(o) ||
      o.userData.surfaceRole !== "floor" ||
      o.userData.referenceImage
    )
      return;
    for (let p: Object3D | null = o; p; p = p.parent)
      if (excluded.has(p.userData.atelierId)) return;
    const position = o.geometry.getAttribute("position"),
      index = o.geometry.getIndex();
    if (!position) return;
    const levels = new Map<number, Vector3[][]>(),
      downward = new Map<number, Vector3[][]>();
    for (let i = 0; i + 2 < (index?.count ?? position.count); i += 3) {
      const triangle = [0, 1, 2].map((j) =>
        new Vector3()
          .fromBufferAttribute(position, index ? index.getX(i + j) : i + j)
          .applyMatrix4(o.matrixWorld),
      );
      const normal = triangle[1]
        .clone()
        .sub(triangle[0])
        .cross(triangle[2].clone().sub(triangle[0]));
      if (normal.lengthSq() < 1e-10 || Math.abs(normal.normalize().y) < 0.98)
        continue;
      const level =
        Math.round((triangle.reduce((s, p) => s + p.y, 0) / 3) * 100) / 100;
      const collection = normal.y > 0 ? levels : downward;
      const list = collection.get(level) ?? [];
      list.push(triangle);
      collection.set(level, list);
    }
    for (const [level, patches] of levels.size ? levels : downward) {
      const bounds = new Box3().setFromPoints(patches.flat());
      result.push({
        id: `${o.uuid}-${level}`,
        name: o.name || "Suelo",
        points: [
          new Vector3(bounds.min.x, level, bounds.min.z),
          new Vector3(bounds.max.x, level, bounds.min.z),
          new Vector3(bounds.max.x, level, bounds.max.z),
          new Vector3(bounds.min.x, level, bounds.max.z),
        ],
        patches,
      });
    }
  });
  return result;
}
