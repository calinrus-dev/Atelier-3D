import {
  Color,
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  RGBAFormat,
  Vector3,
} from "three";
import type { Environment } from "../document/environment";
import { kelvinColor } from "./scene-lights";
import { sunDirection } from "./sunlight";

/** Peak of the drawn sun. Bounded so the scene gain cannot overflow half-float targets. */
const SUN_DISC_PEAK = 30;

/**
 * Scene-linear sky radiance per unit direction, on the scale of the directional sun:
 * 1 is roughly a white surface under full daylight, before the scene gain.
 * `sunDisc` belongs to the visible background only. The directional light already
 * carries that energy, so reflected light must be sampled without it.
 */
export function skyRadiance(env: Environment, sunDisc: boolean) {
  const sun = sunDirection(env);
  const sunColor = new Color(kelvinColor(env.sunKelvin));
  const night = env.preset === "night" || env.sunElevation <= 1;
  const dusk = !night && (env.sunElevation < 18 || env.sunKelvin < 4300);
  const zenith = new Color(night ? "#081226" : dusk ? "#2b426b" : "#2566a8");
  const horizon = new Color(night ? "#1a2840" : dusk ? "#e49d6b" : "#cfe0ea");
  const ground = new Color(night ? "#10141c" : dusk ? "#594c42" : "#7c7b72");
  const sunVisible = !night && env.sunIntensity > 0;
  return (direction: Vector3, target: Color) => {
    if (direction.y < 0)
      return target.copy(horizon).lerp(ground, Math.pow(-direction.y, 0.35));
    target.copy(horizon).lerp(zenith, Math.pow(direction.y, 0.45));
    if (!sunVisible) return target;
    const cosine = Math.max(0, direction.dot(sun));
    let glow = Math.pow(cosine, dusk ? 6 : 14) * (dusk ? 0.55 : 0.35);
    // Falls to a tenth one degree away from the centre.
    if (sunDisc) glow += SUN_DISC_PEAK * Math.exp((cosine - 1) * 15000);
    target.r += sunColor.r * glow;
    target.g += sunColor.g * glow;
    target.b += sunColor.b * glow;
    return target;
  };
}

/** Bakes the sky with the row order and orientation of an imported Radiance HDR. */
export function skyTexture(
  env: Environment,
  { width = 256, sunDisc = false } = {},
) {
  const height = width / 2;
  const data = new Uint16Array(width * height * 4);
  const radiance = skyRadiance(env, sunDisc);
  const direction = new Vector3();
  const color = new Color();
  const opaque = DataUtils.toHalfFloat(1);
  for (let y = 0; y < height; y++) {
    const theta = ((y + 0.5) / height) * Math.PI;
    for (let x = 0; x < width; x++) {
      // Inverse of Three's equirectUv, as in environmentBakeLights.
      const phi = ((x + 0.5) / width) * 2 * Math.PI;
      direction.set(
        -Math.sin(theta) * Math.cos(phi),
        Math.cos(theta),
        -Math.sin(theta) * Math.sin(phi),
      );
      radiance(direction, color);
      const i = (y * width + x) * 4;
      data[i] = DataUtils.toHalfFloat(color.r);
      data[i + 1] = DataUtils.toHalfFloat(color.g);
      data[i + 2] = DataUtils.toHalfFloat(color.b);
      data[i + 3] = opaque;
    }
  }
  const texture = new DataTexture(
    data,
    width,
    height,
    RGBAFormat,
    HalfFloatType,
  );
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.flipY = true;
  texture.needsUpdate = true;
  return texture;
}
