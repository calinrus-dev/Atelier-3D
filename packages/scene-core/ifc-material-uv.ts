import {
  Float32BufferAttribute,
  Matrix3,
  Vector3,
  type BufferGeometry,
  type Mesh,
  type Object3D,
} from "three";

const projectedFrames = new WeakMap<BufferGeometry, Matrix3>();
export function hasMetricIFCUV(mesh: Mesh) {
  return projectedFrames.has(mesh.geometry);
}

export function isIFCSurface(object: Object3D): boolean {
  for (let parent: Object3D | null = object; parent; parent = parent.parent)
    if (parent.userData.sourceInfo?.format === "ifc") return true;
  return false;
}

/** Split face seams and measure each triangular face in world metres. Keep the
 * UV origin attached to the mesh so moving a wall does not slide its finish. */
export function projectIFCGeometry(mesh: Mesh) {
  const source = mesh.geometry;
  const geometry = source.index ? source.toNonIndexed() : source.clone();
  const position = geometry.getAttribute("position");
  const uv = new Float32BufferAttribute(
    new Float32Array(position.count * 2),
    2,
  );
  geometry.deleteAttribute("tangent");
  geometry.setAttribute("uv", uv);
  const linear = new Matrix3().setFromMatrix4(mesh.matrixWorld);
  writeMetricUV(geometry, linear);
  projectedFrames.set(geometry, linear);
  return geometry;
}

export function syncIFCUV(mesh: Mesh) {
  const previous = projectedFrames.get(mesh.geometry);
  if (!previous) return;
  const linear = new Matrix3().setFromMatrix4(mesh.matrixWorld);
  if (!previous.equals(linear)) {
    writeMetricUV(mesh.geometry, linear);
    previous.copy(linear);
  }
}

function writeMetricUV(geometry: BufferGeometry, linear: Matrix3) {
  const position = geometry.getAttribute("position"),
    uv = geometry.getAttribute("uv");
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  const normal = new Vector3(),
    edge = new Vector3();
  const u = new Vector3(),
    v = new Vector3();
  const up = new Vector3(0, 1, 0),
    east = new Vector3(1, 0, 0);
  for (let i = 0; i + 2 < position.count; i += 3) {
    a.fromBufferAttribute(position, i).applyMatrix3(linear);
    b.fromBufferAttribute(position, i + 1).applyMatrix3(linear);
    c.fromBufferAttribute(position, i + 2).applyMatrix3(linear);
    normal.subVectors(b, a).cross(edge.subVectors(c, a)).normalize();
    if (Math.abs(normal.y) > 0.999)
      u.copy(east).addScaledVector(normal, -normal.x).normalize();
    else u.crossVectors(up, normal).normalize();
    v.crossVectors(normal, u);
    uv.setXY(i, a.dot(u), a.dot(v));
    uv.setXY(i + 1, b.dot(u), b.dot(v));
    uv.setXY(i + 2, c.dot(u), c.dot(v));
  }
  uv.needsUpdate = true;
}
