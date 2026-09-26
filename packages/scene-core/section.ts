import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  DoubleSide,
  Plane,
  ShapeUtils,
  Vector2,
  Vector3,
  type Object3D,
} from "three";
import type { Section } from "../document/precision";

const EPS = 1e-5;
export function cutPlane(section: Section) {
  const n = new Vector3();
  n[section.axis] = section.flip ? 1 : -1;
  return new Plane(n, -section.position * n[section.axis]);
}

export function clippedGeometry(source: BufferGeometry, plane: Plane) {
  const attributes = Object.entries(source.attributes).filter(
    ([, a]) => a.itemSize <= 4,
  );
  const output = Object.fromEntries(
    attributes.map(([name]) => [name, [] as number[]]),
  );
  const result = new BufferGeometry(),
    index = source.index,
    count = index?.count ?? source.getAttribute("position").count;
  const vertex = (i: number) =>
    Object.fromEntries(
      attributes.map(([name, attr]) => [
        name,
        Array.from({ length: attr.itemSize }, (_, c) =>
          attr.getComponent(index ? index.getX(i) : i, c),
        ),
      ]),
    );
  let start = 0,
    lastMaterial = -1,
    groupStart = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    const triangle = [vertex(i), vertex(i + 1), vertex(i + 2)],
      polygon: typeof triangle = [];
    for (let j = 0; j < 3; j++) {
      const a = triangle[j],
        b = triangle[(j + 1) % 3],
        da = plane.distanceToPoint(new Vector3(...a.position)),
        db = plane.distanceToPoint(new Vector3(...b.position));
      if (da >= 0) polygon.push(a);
      if (da < 0 !== db < 0) {
        const t = da / (da - db);
        polygon.push(
          Object.fromEntries(
            attributes.map(([name]) => [
              name,
              a[name].map((v, k) => v + (b[name][k] - v) * t),
            ]),
          ),
        );
      }
    }
    const material =
      source.groups.find((g) => i >= g.start && i < g.start + g.count)
        ?.materialIndex ?? 0;
    if (lastMaterial !== material) {
      if (start > groupStart)
        result.addGroup(groupStart, start - groupStart, lastMaterial);
      groupStart = start;
      lastMaterial = material;
    }
    for (let j = 1; j < polygon.length - 1; j++)
      for (const v of [polygon[0], polygon[j], polygon[j + 1]]) {
        for (const [name] of attributes) output[name].push(...v[name]);
        start++;
      }
  }
  if (start > groupStart)
    result.addGroup(groupStart, start - groupStart, lastMaterial);
  for (const [name, attribute] of attributes)
    result.setAttribute(
      name,
      new Float32BufferAttribute(output[name], attribute.itemSize),
    );
  result.normalizeNormals();
  return result;
}

/** Closed contours, including holes, are triangulated into actual geometry for raster and photo exports. */
export function sectionCap(
  geometry: BufferGeometry,
  plane: Plane,
): BufferGeometry {
  const position = geometry.getAttribute("position"),
    index = geometry.index;
  const segments: [Vector3, Vector3][] = [];
  const point = (i: number) =>
    new Vector3().fromBufferAttribute(position, index ? index.getX(i) : i);
  for (let i = 0; i + 2 < (index?.count ?? position.count); i += 3) {
    const triangle = [point(i), point(i + 1), point(i + 2)],
      crossings: Vector3[] = [];
    for (let j = 0; j < 3; j++) {
      const a = triangle[j],
        b = triangle[(j + 1) % 3],
        da = plane.distanceToPoint(a),
        db = plane.distanceToPoint(b);
      if (Math.abs(da) < EPS) crossings.push(a);
      if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS))
        crossings.push(a.clone().lerp(b, da / (da - db)));
    }
    const unique = crossings.filter(
      (p, i) =>
        !crossings.slice(0, i).some((q) => p.distanceToSquared(q) < EPS * EPS),
    );
    if (unique.length === 2) segments.push([unique[0], unique[1]]);
  }
  const key = (p: Vector3) =>
    p
      .toArray()
      .map((v) => Math.round(v / EPS))
      .join(",");
  const positions = new Map<string, Vector3>(),
    graph = new Map<string, Set<string>>();
  for (const [a, b] of segments) {
    const ka = key(a),
      kb = key(b);
    if (ka === kb) continue;
    positions.set(ka, a);
    positions.set(kb, b);
    if (!graph.has(ka)) graph.set(ka, new Set());
    if (!graph.has(kb)) graph.set(kb, new Set());
    graph.get(ka)!.add(kb);
    graph.get(kb)!.add(ka);
  }
  const loops: Vector3[][] = [];
  while (graph.size) {
    const start = graph.keys().next().value!,
      path: string[] = [start];
    let current = start;
    for (let step = 0; step <= segments.length; step++) {
      const next = graph.get(current)?.values().next().value;
      if (!next) {
        graph.delete(current);
        break;
      }
      graph.get(current)!.delete(next);
      graph.get(next)?.delete(current);
      if (!graph.get(current)?.size) graph.delete(current);
      if (!graph.get(next)?.size) graph.delete(next);
      if (next === start) {
        if (path.length >= 3) loops.push(path.map((k) => positions.get(k)!));
        break;
      }
      path.push(next);
      current = next;
    }
  }
  const tangent = new Vector3(
    Math.abs(plane.normal.x) < 0.9 ? 1 : 0,
    Math.abs(plane.normal.x) < 0.9 ? 0 : 1,
    0,
  )
    .cross(plane.normal)
    .normalize();
  const bitangent = plane.normal.clone().cross(tangent).normalize();
  const rings = loops.map((points) => ({
    points,
    uv: points.map((p) => new Vector2(p.dot(tangent), p.dot(bitangent))),
  }));
  const contains = (p: Vector2, polygon: Vector2[]) => {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i],
        b = polygon[j];
      if (
        a.y > p.y !== b.y > p.y &&
        p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
      )
        inside = !inside;
    }
    return inside;
  };
  const parents = rings.map((r, i) =>
    rings
      .map((other, j) => (i !== j && contains(r.uv[0], other.uv) ? j : -1))
      .filter((j) => j >= 0),
  );
  const vertices: number[] = [];
  rings.forEach((ring, i) => {
    if (parents[i].length % 2) return;
    const holes = rings.filter(
      (_, j) =>
        parents[j].length === parents[i].length + 1 && parents[j].includes(i),
    );
    const all = [ring, ...holes].flatMap((r) => r.points);
    for (const face of ShapeUtils.triangulateShape(
      ring.uv,
      holes.map((h) => h.uv),
    ))
      for (const v of face)
        vertices.push(
          ...all[v]
            .clone()
            .addScaledVector(plane.normal, EPS * 2)
            .toArray(),
        );
  });
  const result = new BufferGeometry();
  result.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  result.computeVertexNormals();
  return result;
}

export function sectionCaps(root: Object3D, section?: Section) {
  const group = new Group(),
    geometries: BufferGeometry[] = [];
  const material = new MeshStandardMaterial({
    color: "#aaa497",
    roughness: 0.95,
    side: DoubleSide,
  });
  group.userData.atelierSectionCap = true;
  if (section?.enabled) {
    const plane = cutPlane(section);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (
        !(o instanceof Mesh) ||
        !o.userData.surfaceRole ||
        o.userData.surfaceRole === "floor-plan"
      )
        return;
      const world = o.geometry.clone().applyMatrix4(o.matrixWorld),
        geometry = sectionCap(world, plane);
      world.dispose();
      if (!geometry.getAttribute("position").count) {
        geometry.dispose();
        return;
      }
      geometries.push(geometry);
      const cap = new Mesh(geometry, material);
      cap.userData.atelierSectionCap = true;
      cap.userData.sourceObject = o;
      cap.renderOrder = 1;
      group.add(cap);
    });
  }
  const update = () => {
    for (const cap of group.children) {
      let visible = true;
      let source: Object3D | null = cap.userData.sourceObject;
      while (source) {
        visible = visible && source.visible;
        source = source.parent;
      }
      cap.visible = visible;
    }
  };
  return {
    group,
    update,
    dispose: () => {
      group.removeFromParent();
      geometries.forEach((g) => g.dispose());
      material.dispose();
    },
  };
}
