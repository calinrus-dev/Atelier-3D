import {
  BackSide,
  DoubleSide,
  Ray,
  Vector3,
  type BufferGeometry,
  type Side,
} from "three";
import type { MeshBVH } from "three-mesh-bvh";

type Emitter = { radiance: number; side: Side };
const pointCount = 128,
  samplesPerHit = 4;
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
function random(index: number) {
  let x = Math.imul(index ^ (index >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (((x ^ (x >>> 16)) >>> 0) + 0.5) / 4294967296;
}

/** Importance-sample world triangles by area × emitted luminance. Two streaming
 * passes keep storage fixed even when an imported façade has many emitters. */
export async function meshEmitterGuide(
  geometry: BufferGeometry,
  materials: Emitter[],
  signal: AbortSignal,
) {
  if (!materials.some((m) => m.radiance > 0)) return null;
  const position = geometry.getAttribute("position"),
    material = geometry.getAttribute("materialIndex");
  const indices = geometry.index,
    triangles = Math.floor((indices?.count ?? position.count) / 3);
  const a = new Vector3(),
    ab = new Vector3(),
    ac = new Vector3(),
    axis = new Vector3();
  function triangle(i: number) {
    const vertex = indices ? indices.getX(3 * i) : 3 * i;
    const emitter = materials[material.getX(vertex)];
    if (!emitter || emitter.radiance <= 0) return 0;
    a.fromBufferAttribute(position, vertex);
    ab.fromBufferAttribute(
      position,
      indices ? indices.getX(3 * i + 1) : 3 * i + 1,
    ).sub(a);
    ac.fromBufferAttribute(
      position,
      indices ? indices.getX(3 * i + 2) : 3 * i + 2,
    ).sub(a);
    axis.crossVectors(ab, ac);
    if (emitter.side === BackSide) axis.negate();
    const weight = 0.5 * axis.length() * emitter.radiance;
    return Number.isFinite(weight) ? weight : 0;
  }
  let total = 0;
  for (let i = 0; i < triangles; i++) {
    if (i % 16384 === 0) {
      await pause();
      signal.throwIfAborted();
    }
    total += triangle(i);
  }
  if (!(total > 0) || !Number.isFinite(total)) return null;
  const points: { position: Vector3; normal: Vector3; twoSided: boolean }[] =
    [];
  let cumulative = 0;
  const target = (j: number) => ((j + random(3 * j + 1)) * total) / pointCount;
  for (let i = 0; i < triangles && points.length < pointCount; i++) {
    if (i % 16384 === 0) {
      await pause();
      signal.throwIfAborted();
    }
    const weight = triangle(i);
    if (weight === 0) continue;
    cumulative += weight;
    axis.normalize();
    const vertex = indices ? indices.getX(3 * i) : 3 * i;
    const twoSided = materials[material.getX(vertex)].side === DoubleSide;
    while (points.length < pointCount && target(points.length) < cumulative) {
      const j = points.length,
        radius = Math.sqrt(random(3 * j + 2)),
        v = random(3 * j + 3);
      points.push({
        position: a
          .clone()
          .addScaledVector(ab, radius * (1 - v))
          .addScaledVector(ac, radius * v),
        normal: axis.clone(),
        twoSided,
      });
    }
  }
  if (points.length !== pointCount) return null;
  const shadow = new Ray(),
    toLight = shadow.direction;
  let rays = 0,
    sequence = 0;
  return {
    count: points.length,
    get visibilityRays() {
      return rays;
    },
    irradiance(
      origin: Vector3,
      normal: Vector3,
      bvh: MeshBVH,
      epsilon: number,
    ) {
      // One point from each quarter of the distribution per hit. A disjoint
      // per-hit scramble changes which parts of partially occluded emitters
      // are visited by neighboring angular samples.
      const offset = Math.floor(random(++sequence) * pointCount);
      shadow.origin.copy(origin);
      let sum = 0;
      for (let j = 0; j < samplesPerHit; j++) {
        const emitter =
          points[(offset + j * (pointCount / samplesPerHit)) % pointCount];
        toLight.subVectors(emitter.position, origin);
        const distanceSq = toLight.lengthSq(),
          distance = Math.sqrt(distanceSq);
        if (distance <= 2 * epsilon) continue;
        toLight.divideScalar(distance);
        const cosSurface = normal.dot(toLight),
          facing = -emitter.normal.dot(toLight);
        const cosEmitter = emitter.twoSided ? Math.abs(facing) : facing;
        if (cosSurface <= 0 || cosEmitter <= 0) continue;
        rays++;
        if (!bvh.raycastFirst(shadow, DoubleSide, epsilon, distance - epsilon))
          sum +=
            (cosSurface * cosEmitter) / Math.max(distanceSq, epsilon * epsilon);
      }
      // Le / p_area = integral(Le dA) for this sampling distribution.
      return Math.min(1e8, (total * sum) / samplesPerHit);
    },
  };
}
