import {
  Box3,
  BufferGeometry,
  DoubleSide,
  Line3,
  Matrix4,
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
  const hits = tree
    .raycast(
      new Ray(point, new Vector3(0.743, 0.391, 0.543).normalize()),
      DoubleSide,
    )
    .map((h) => h.distance)
    .filter((d) => d > 1e-6)
    .sort((a, b) => a - b);
  return (
    hits.filter((d, i) => i === 0 || d - hits[i - 1] > 1e-5).length % 2 === 1
  );
}
export function meshesOverlap(
  a: BufferGeometry,
  am: Matrix4,
  b: BufferGeometry,
  bm: Matrix4,
) {
  const at = spatialIndex(a),
    bt = spatialIndex(b);
  if (!at || !bt) return false;
  const relative = am.clone().invert().multiply(bm);
  if (at.intersectsGeometry(b, relative)) return true;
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
export function visibleSolid(o: Object3D) {
  let current: Object3D | null = o;
  while (current) {
    if (
      !current.visible ||
      current.userData.atelierRuntime ||
      ["floor", "ceiling"].includes(current.userData.surfaceRole)
    )
      return false;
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
