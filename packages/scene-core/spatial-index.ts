import {
  Box3,
  BufferGeometry,
  DoubleSide,
  Line3,
  Matrix4,
  Matrix3,
  Mesh,
  Ray,
  Vector3,
  type Object3D,
} from "three";
import { MeshBVH, acceleratedRaycast, ExtendedTriangle } from "three-mesh-bvh";
/** Weak ownership follows geometry lifetime. Indirect mode preserves source indices. */
const trees = new WeakMap<BufferGeometry, MeshBVH>();
export function spatialIndex(geometry: BufferGeometry) {
  let tree = trees.get(geometry);
  if (!tree && geometry.getAttribute("position")?.count >= 3) {
    tree = new MeshBVH(geometry, { indirect: true, targetLeafSize: 10 });
    trees.set(geometry, tree);
    geometry.boundsTree = tree;
    geometry.addEventListener("dispose", () => {
      trees.delete(geometry);
      geometry.boundsTree = undefined;
    });
  }
  return tree;
}
export function accelerateScene(root: Object3D) {
  root.traverse((o) => {
    if (o instanceof Mesh && !Reflect.get(o, "isSkinnedMesh")) {
      spatialIndex(o.geometry);
      o.raycast = acceleratedRaycast;
    }
  });
}
function insideMesh(geometry: BufferGeometry, point: Vector3) {
  const tree = spatialIndex(geometry);
  if (!tree || !geometry.boundingBox?.containsPoint(point)) return false;
  const direction = new Vector3(0.743, 0.391, 0.543).normalize();
  const hits = tree
    .raycast(new Ray(point, direction), DoubleSide)
    .filter((h) => h.distance > 1e-6)
    .sort((a, b) => a.distance - b.distance);
  // Merged wall blocks share internal faces. Entry + exit at the same
  // distance cancel; deduplicating them into one crossing invents a solid
  // across a perfectly open doorway. Coplanar triangles with the same normal
  // still count once (a ray can hit the diagonal of a quad).
  let winding = 0;
  for (let i = 0; i < hits.length;) {
    const distance = hits[i].distance;
    let enters = false,
      exits = false;
    while (i < hits.length && hits[i].distance - distance < 1e-5) {
      const dot = hits[i].face!.normal.dot(direction);
      enters ||= dot < -1e-7;
      exits ||= dot > 1e-7;
      i++;
    }
    winding += Number(exits) - Number(enters);
  }
  return winding !== 0;
}
export function meshesOverlap(
  a: BufferGeometry,
  am: Matrix4,
  b: BufferGeometry,
  bm: Matrix4,
  containment = true,
) {
  const at = spatialIndex(a),
    bt = spatialIndex(b);
  if (!at || !bt) return false;
  const relative = am.clone().invert().multiply(bm);
  if (at.intersectsGeometry(b, relative)) return true;
  if (!containment) return false;
  // Surface intersections alone miss one closed solid entirely within another.
  const ap = a.getAttribute("position"),
    bp = b.getAttribute("position");
  return (
    insideMesh(
      a,
      new Vector3().fromBufferAttribute(bp, 0).applyMatrix4(relative),
    ) ||
    insideMesh(
      b,
      new Vector3().fromBufferAttribute(ap, 0).applyMatrix4(relative.invert()),
    )
  );
}
export function physicalVisible(o: Object3D) {
  for (let current: Object3D | null = o; current; current = current.parent)
    if (
      !(current.userData.atelierPhysicalVisible ?? current.visible) ||
      current.userData.referenceImage ||
      current.userData.atelierRuntime
    )
      return false;
  return true;
}
export function inheritedPhysics(
  o: Object3D,
  key: "collisionMode" | "walkable",
): unknown {
  for (let current: Object3D | null = o; current; current = current.parent)
    if (current.userData[key] !== undefined) return current.userData[key];
}
export function visibleSolid(o: Object3D) {
  if (inheritedPhysics(o, "collisionMode") === "none") return false;
  if (!physicalVisible(o)) return false;
  let current: Object3D | null = o;
  while (current) {
    if (current.userData.surfaceRole === "stairs") return false;
    current = current.parent;
  }
  return o instanceof Mesh;
}
/** World-space capsule vs actual triangles also works under nonuniform parents. */
export function capsuleClear(
  root: Object3D,
  eye: Vector3,
  floor: number,
  eyeHeight: number,
  radius = 0.18,
) {
  root.updateMatrixWorld(true);
  const segment = new Line3(
    new Vector3(eye.x, floor + radius + 0.02, eye.z),
    new Vector3(
      eye.x,
      Math.max(floor + radius + 0.02, floor + eyeHeight - 0.08),
      eye.z,
    ),
  );
  const worldBounds = new Box3()
    .setFromPoints([segment.start, segment.end])
    .expandByScalar(radius);
  let clear = true;
  root.traverse((o) => {
    if (!clear || !(o instanceof Mesh) || !visibleSolid(o)) return;
    const tree = spatialIndex(o.geometry);
    if (!tree) return;
    const inverse = o.matrixWorld.clone().invert(),
      localBounds = worldBounds.clone().applyMatrix4(inverse),
      tri = new ExtendedTriangle();
    // A capsule fully enclosed in a closed solid has no triangle crossing.
    if (
      inheritedPhysics(o, "collisionMode") !== "surface" &&
      insideMesh(
        o.geometry,
        segment.start.clone().lerp(segment.end, 0.5).applyMatrix4(inverse),
      )
    ) {
      clear = false;
      return;
    }
    if (
      tree.shapecast({
        intersectsBounds: (b) => b.intersectsBox(localBounds),
        intersectsTriangle: (t) => {
          tri.a.copy(t.a).applyMatrix4(o.matrixWorld);
          tri.b.copy(t.b).applyMatrix4(o.matrixWorld);
          tri.c.copy(t.c).applyMatrix4(o.matrixWorld);
          tri.needsUpdate = true;
          return (
            tri.closestPointToSegment(segment, new Vector3(), new Vector3()) <
            radius - 0.003
          );
        },
      })
    )
      clear = false;
  });
  return clear;
}

/** Two-sided floor query independent of a render material's culling policy. */
export function supportBelow(
  floors: readonly Mesh[],
  origin: Vector3,
  distance: number,
): Vector3 | null {
  const worldRay = new Ray(origin, new Vector3(0, -1, 0));
  let nearest = distance + 1e-6,
    result: Vector3 | null = null;
  for (const mesh of floors) {
    if (!physicalVisible(mesh)) continue;
    const tree = spatialIndex(mesh.geometry);
    if (!tree) continue;
    const localRay = worldRay
        .clone()
        .applyMatrix4(mesh.matrixWorld.clone().invert()),
      normalMatrix = new Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (const hit of tree.raycast(localRay, DoubleSide)) {
      if (!hit.face) continue;
      const normalY = hit.face.normal.clone().applyNormalMatrix(normalMatrix).y;
      if (
        (inheritedPhysics(mesh, "collisionMode") === "surface"
          ? Math.abs(normalY)
          : normalY) <= 0.5
      )
        continue;
      const point = hit.point.clone().applyMatrix4(mesh.matrixWorld),
        d = origin.y - point.y;
      if (d >= -1e-5 && d <= distance && d < nearest) {
        nearest = d;
        result = point;
      }
    }
  }
  return result;
}
