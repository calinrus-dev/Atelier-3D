import {
  DataTexture,
  EquirectangularReflectionMapping,
  FloatType,
  Group,
  LinearFilter,
  Mesh,
  MeshPhysicalMaterial,
  PlaneGeometry,
  RGBAFormat,
} from "three";
import { defaultLighting, newProject } from "../packages/document";
import { environments } from "../packages/document/environment";
import { setEnvironmentTexture } from "../packages/scene-core/environment-texture";
import { PhotoRenderer } from "../packages/viewer-runtime/photo";

/** Reflect a uniform unit-radiance environment with a rough, white receiver. */
export async function renderFurnace(guiding: "off" | "radiance-cache") {
  const texture = new DataTexture(
    new Float32Array(64 * 32 * 4).fill(1),
    64,
    32,
    RGBAFormat,
    FloatType,
  );
  texture.mapping = EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  const group = new Group();
  const material = new MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.65,
    specularIntensity: 0,
  });
  const geometry = new PlaneGeometry(4, 4);
  group.add(new Mesh(geometry, material));
  setEnvironmentTexture(group, texture);
  const project = newProject();
  const lighting = {
    ...defaultLighting,
    ...project.lighting,
    environment: {
      ...environments.studio,
      hdrIntensity: 0.05,
      sunIntensity: 0,
      sky: true,
    },
  };
  const started = performance.now();
  const photo = new PhotoRenderer(
    group,
    { ...project.camera, position: [0, 0, 2], target: [0, 0, 0], fov: 36 },
    {
      width: 64,
      height: 64,
      bounces: 3,
      textureSize: 64,
      guiding,
      seed: 123456,
    },
    lighting,
  );
  try {
    const errors: string[] = [];
    photo.renderer.debug.onShaderError = (gl, _program, _vertex, fragment) => {
      errors.push(gl.getShaderInfoLog(fragment) ?? "shader");
    };
    const signal = new AbortController().signal;
    await photo.prepare(signal, () => {});
    const prepared = performance.now();
    await photo.refineSamples(1, signal);
    const first = performance.now();
    await photo.refineSamples(5, signal);
    const finished = performance.now();
    const { data } = photo.readLinearRadiance();
    let mean = 0,
      maximum = 0;
    for (let i = 0; i < data.length; i += 4) {
      mean += data[i];
      maximum = Math.max(maximum, data[i]);
    }
    return {
      guiding,
      prepareMs: prepared - started,
      firstImageMs: first - started,
      fiveAdditionalSamplesMs: finished - first,
      mean: mean / (data.length / 4),
      maximum,
      samples: photo.samples,
      stats: photo.guidingStats,
      errors,
    };
  } finally {
    photo.dispose();
    geometry.dispose();
    material.dispose();
    texture.dispose();
  }
}
