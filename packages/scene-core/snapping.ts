import {
  BufferGeometry,
  EdgesGeometry,
  Line3,
  Mesh,
  Vector3,
  type Object3D,
} from "three";
const edges = new WeakMap<BufferGeometry, EdgesGeometry>();
export function surfaceSnap(
  object: Object3D,
  point: Vector3,
  tolerance = 0.08,
) {
  if (!(object instanceof Mesh) || object.userData.atelierRuntime) return null;
  let features = edges.get(object.geometry);
  if (!features) {
    features = new EdgesGeometry(object.geometry, 1);
    edges.set(object.geometry, features);
    const own = features;
    object.geometry.addEventListener("dispose", () => {
      own.dispose();
      edges.delete(object.geometry);
    });
  }
  const positions = features.getAttribute("position");
  // Bound interaction work on dense imported meshes; triangle BVH picking still works.
  if (positions.count > 100000) return null;
  let distance = tolerance,
    result: null | { point: Vector3; kind: "vértice" | "arista" } = null;
  const a = new Vector3(),
    b = new Vector3(),
    closest = new Vector3(),
    line = new Line3();
  for (let i = 0; i < positions.count; i += 2) {
    a.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
    b.fromBufferAttribute(positions, i + 1).applyMatrix4(object.matrixWorld);
    for (const vertex of [a, b]) {
      const d = vertex.distanceTo(point);
      if (d < distance) {
        distance = d;
        result = { point: vertex.clone(), kind: "vértice" };
      }
    }
    line.set(a, b).closestPointToPoint(point, true, closest);
    const d = closest.distanceTo(point);
    if (
      d < distance &&
      !(result?.kind === "vértice" && distance < tolerance * 0.6)
    ) {
      distance = d;
      result = { point: closest.clone(), kind: "arista" };
    }
  }
  return result;
}
export function nearestSceneFeature(
  root: Object3D,
  point: Vector3,
  excluded: Set<Object3D>,
  tolerance = 0.08,
): ReturnType<typeof surfaceSnap> {
  let best: ReturnType<typeof surfaceSnap> = null,
    distance = tolerance;
  root.traverseVisible((object) => {
    let p: Object3D | null = object;
    while (p) {
      if (excluded.has(p)) return;
      p = p.parent;
    }
    if (!(object instanceof Mesh)) return;
    object.geometry.computeBoundingBox();
    const box = object.geometry
      .boundingBox!.clone()
      .applyMatrix4(object.matrixWorld);
    if (box.distanceToPoint(point) > distance) return;
    const candidate = surfaceSnap(object, point, distance);
    if (candidate) {
      best = candidate;
      distance = candidate.point.distanceTo(point);
    }
  });
  return best;
}
