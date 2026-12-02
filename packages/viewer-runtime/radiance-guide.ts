import {
  Box3,
  DataTexture,
  DataUtils,
  DirectionalLight,
  DoubleSide,
  FloatType,
  HalfFloatType,
  Matrix4,
  MeshStandardMaterial,
  NearestFilter,
  PointLight,
  Ray,
  RectAreaLight,
  RGFormat,
  SpotLight,
  Vector3,
  type BufferGeometry,
  type Color,
  type Light,
  type Material,
  type Object3D,
  type Scene,
} from "three";
import type { MeshBVH } from "three-mesh-bvh";
import { meshEmitterGuide } from "./mesh-emitter-guide";

export type GuideScene = {
  geometry: BufferGeometry;
  bvh: MeshBVH;
  materials: Material[];
  lights: Light[];
};
export type GuideStats = {
  active: boolean;
  prepareMs: number;
  rays: number;
  probes: number;
  directionalBins: number;
  emitterPoints: number;
  emitterVisibilityRays: number;
};
export type RadianceGuide = {
  texture: DataTexture;
  min: Vector3;
  size: Vector3;
  stats: GuideStats;
};
const columns = 16,
  bands = 4;
export const directionalBins = columns * bands;
const normalBuckets = 27,
  solidAngle = (4 * Math.PI) / directionalBins;
const luminance = (r: number, g: number, b: number) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;
const lightness = (color: Color) => luminance(color.r, color.g, color.b);
const boundedRadiance = (value: number) =>
  Number.isFinite(value) ? Math.min(1e8, Math.max(0, value)) : 0;

/** Uniform in azimuth and height gives equal probability per unit solid angle. */
export function binDirection(
  bin: number,
  u: number,
  v: number,
  target: Vector3,
  width = columns,
  height = bands,
) {
  const phi = (2 * Math.PI * ((bin % width) + u)) / width;
  const y = (2 * (Math.floor(bin / width) + v)) / height - 1;
  const radius = Math.sqrt(Math.max(0, 1 - y * y));
  return target.set(radius * Math.cos(phi), y, radius * Math.sin(phi));
}
const centers = Array.from({ length: directionalBins }, (_, i) =>
  binDirection(i, 0.5, 0.5, new Vector3()),
);
const normals = Array.from({ length: normalBuckets }, (_, i) =>
  new Vector3(
    (i % 3) - 1,
    (Math.floor(i / 3) % 3) - 1,
    Math.floor(i / 9) - 1,
  ).normalize(),
);

/** Each RG texel stores (density per steradian, cumulative bin mass). Quantize the
 * CDF first so inverse sampling and evaluation agree even for very small lights. */
export function productRow(
  incident: Float32Array,
  normal: Vector3,
  data: Float32Array,
  offset: number,
) {
  let total = 0;
  for (let i = 0; i < directionalBins; i++) {
    total += boundedRadiance(incident[i]) * Math.max(0, normal.dot(centers[i]));
    data[offset + 2 * i + 1] = total;
  }
  if (!(total > 0) || !Number.isFinite(total)) {
    data.fill(0, offset, offset + 2 * directionalBins);
    return false;
  }
  let previous = 0;
  for (let i = 0; i < directionalBins; i++) {
    const index = offset + 2 * i;
    const cumulative =
      i === directionalBins - 1
        ? 1
        : Math.min(1, Math.fround(data[index + 1] / total));
    data[index] = (cumulative - previous) / solidAngle;
    data[index + 1] = cumulative;
    previous = cumulative;
  }
  return true;
}

function environmentSampler(scene: Scene) {
  const texture = scene.environment;
  if (!(texture instanceof DataTexture)) return () => 0;
  const { data, width, height } = texture.image;
  const rotation = new Matrix4()
    .makeRotationFromEuler(scene.environmentRotation)
    .invert();
  const direction = new Vector3();
  const array = data as Uint8Array | Uint16Array | Float32Array;
  const channels = array.length / (width * height);
  if (channels < 3) return () => 0;
  const decode =
    texture.type === HalfFloatType
      ? DataUtils.fromHalfFloat
      : array instanceof Uint8Array
        ? (n: number) => n / 255
        : (n: number) => n;
  return (ray: Vector3) => {
    direction.copy(ray).transformDirection(rotation);
    const u = Math.atan2(direction.z, direction.x) / (2 * Math.PI) + 0.5;
    const v = Math.asin(Math.max(-1, Math.min(1, direction.y))) / Math.PI + 0.5;
    const x = Math.floor(u * width) % width,
      y = Math.min(
        height - 1,
        Math.floor((texture.flipY ? 1 - v : v) * height),
      );
    const idx = (y * width + x) * channels;
    return boundedRadiance(
      scene.environmentIntensity *
        luminance(
          decode(array[idx]),
          decode(array[idx + 1]),
          decode(array[idx + 2]),
        ),
    );
  };
}

function guideLights(lights: Light[]) {
  const sources = lights.flatMap((light) => {
    if (
      !(
        light instanceof PointLight ||
        light instanceof DirectionalLight ||
        light instanceof RectAreaLight ||
        light instanceof SpotLight
      ) ||
      light.intensity <= 0
    )
      return [];
    const position = light.getWorldPosition(new Vector3());
    const axis =
      light instanceof DirectionalLight || light instanceof SpotLight
        ? position
            .clone()
            .sub(light.target.getWorldPosition(new Vector3()))
            .normalize()
        : new Vector3(0, 0, -1).transformDirection(light.matrixWorld);
    const power = lightness(light.color) * light.intensity;
    return [{ light, position, axis, power }];
  });
  // This is a proposal estimate. The transport integrator still samples all lights.
  return sources.sort((a, b) => b.power - a.power).slice(0, 8);
}

/** Static two-cascade proposal for the frozen photograph. The fine lattice traces
 * local visibility; the coarse one uses four times as many directions beyond the
 * split. The cache approximates emission and one lit diffuse reflection. */
export async function buildRadianceGuide(
  merged: GuideScene,
  scene: Scene,
  root: Object3D,
  signal: AbortSignal,
): Promise<RadianceGuide> {
  const started = performance.now();
  signal.throwIfAborted();
  const bounds = new Box3().setFromObject(root);
  if (bounds.isEmpty())
    bounds.set(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
  const size = bounds.getSize(new Vector3());
  const epsilon = Math.max(0.00005, size.length() * 0.000002);
  bounds.expandByScalar(Math.max(0.02, size.length() * 0.015));
  bounds.getSize(size);
  const stats: GuideStats = {
    active: false,
    prepareMs: 0,
    rays: 0,
    probes: 72,
    directionalBins,
    emitterPoints: 0,
    emitterVisibilityRays: 0,
  };
  const ray = new Ray(),
    shadow = new Ray(),
    normal = new Vector3(),
    toLight = new Vector3();
  const background = environmentSampler(scene),
    lights = guideLights(merged.lights);
  const attr = merged.geometry.getAttribute("materialIndex");
  const emissive = await meshEmitterGuide(
    merged.geometry,
    merged.materials.map((m) => ({
      side: m.side,
      radiance:
        m instanceof MeshStandardMaterial
          ? boundedRadiance(lightness(m.emissive) * m.emissiveIntensity)
          : 0,
    })),
    signal,
  );
  function trace(near: number, far: number) {
    stats.rays++;
    const hit = merged.bvh.raycastFirst(ray, DoubleSide, near, far);
    if (!hit?.face || hit.distance >= far)
      return {
        radiance: far === Infinity ? background(ray.direction) : 0,
        transmittance: 1,
      };
    const mat = merged.materials[attr.getX(hit.face.a)];
    let value = 0;
    if (mat instanceof MeshStandardMaterial) {
      value = lightness(mat.emissive) * mat.emissiveIntensity;
      normal.copy(hit.face.normal);
      if (normal.dot(ray.direction) > 0) normal.negate();
      const reflectance =
        (lightness(mat.color) * (1 - mat.metalness)) / Math.PI;
      shadow.origin.copy(hit.point).addScaledVector(normal, epsilon);
      if (emissive && reflectance > 0)
        value +=
          reflectance *
          emissive.irradiance(shadow.origin, normal, merged.bvh, epsilon);
      for (const { light, position, axis, power } of lights) {
        let distance = Infinity,
          irradiance = power;
        if (light instanceof DirectionalLight) toLight.copy(axis);
        else {
          toLight.subVectors(position, shadow.origin);
          distance = toLight.length();
          if (distance <= epsilon) continue;
          toLight.divideScalar(distance);
          irradiance /= Math.max(0.01, distance * distance);
          if (light instanceof RectAreaLight)
            irradiance *=
              light.width * light.height * Math.max(0, -axis.dot(toLight));
          if (
            light instanceof SpotLight &&
            axis.dot(toLight) < Math.cos(light.angle)
          )
            continue;
        }
        const contribution =
          reflectance * irradiance * Math.max(0, normal.dot(toLight));
        if (contribution <= 0) continue;
        shadow.direction.copy(toLight);
        stats.rays++;
        if (
          !merged.bvh.raycastFirst(
            shadow,
            DoubleSide,
            epsilon,
            distance - epsilon,
          )
        )
          value += contribution;
      }
    }
    return {
      radiance: Number.isFinite(value) ? Math.min(1e8, Math.max(0, value)) : 0,
      transmittance: 0,
    };
  }
  // Parallax at the interval split is comparable to the nominal angular footprint.
  // Equal-area azimuth/height bins are anisotropic, so this is a scale estimate,
  // not the paper's directional bound for octahedral probes (Ikkala et al., §4).
  const fineSpacing = Math.max(size.x, size.y, size.z) / 4;
  const nominalAngle = Math.acos(1 - 2 / 16);
  const split = fineSpacing / (2 * Math.sin(nominalAngle));
  async function cascade(
    grid: number,
    width: number,
    height: number,
    strata: number,
    far: boolean,
  ) {
    const n = width * height,
      values = new Float32Array(grid ** 3 * n * 2);
    for (let cell = 0; cell < grid ** 3; cell++) {
      if (cell % 4 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        signal.throwIfAborted();
      }
      ray.origin
        .set(
          ((cell % grid) + 0.5) / grid,
          ((Math.floor(cell / grid) % grid) + 0.5) / grid,
          (Math.floor(cell / (grid * grid)) + 0.5) / grid,
        )
        .multiply(size)
        .add(bounds.min);
      for (let bin = 0; bin < n; bin++) {
        let sum = 0,
          trans = 0;
        for (let y = 0; y < strata; y++)
          for (let x = 0; x < strata; x++) {
            binDirection(
              bin,
              (x + 0.5) / strata,
              (y + 0.5) / strata,
              ray.direction,
              width,
              height,
            );
            const sample = trace(far ? split : epsilon, far ? Infinity : split);
            sum += sample.radiance;
            trans += sample.transmittance;
          }
        const idx = (cell * n + bin) * 2;
        values[idx] = sum / (strata * strata);
        values[idx + 1] = trans / (strata * strata);
      }
    }
    return values;
  }
  const local = await cascade(4, 8, 2, 4, false),
    distant = await cascade(2, columns, bands, 2, true);
  const data = new Float32Array(64 * normalBuckets * directionalBins * 2),
    incident = new Float32Array(directionalBins);
  for (let cell = 0; cell < 64; cell++) {
    const parent =
      Math.floor((cell % 4) / 2) +
      2 * Math.floor((Math.floor(cell / 4) % 4) / 2) +
      4 * Math.floor(cell / 32);
    for (let i = 0; i < directionalBins; i++) {
      const base =
        2 *
        (cell * 16 +
          Math.floor((i % columns) / 2) +
          8 * Math.floor(i / (columns * 2)));
      incident[i] =
        local[base] +
        local[base + 1] * distant[2 * (parent * directionalBins + i)];
    }
    for (let j = 0; j < normalBuckets; j++) {
      if (
        productRow(
          incident,
          normals[j],
          data,
          2 * directionalBins * (cell * normalBuckets + j),
        )
      )
        stats.active = true;
    }
  }
  const texture = new DataTexture(
    data,
    directionalBins,
    64 * normalBuckets,
    RGFormat,
    FloatType,
  );
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  stats.emitterPoints = emissive?.count ?? 0;
  stats.emitterVisibilityRays = emissive?.visibilityRays ?? 0;
  stats.rays += stats.emitterVisibilityRays;
  stats.prepareMs = performance.now() - started;
  return { texture, min: bounds.min, size, stats };
}
