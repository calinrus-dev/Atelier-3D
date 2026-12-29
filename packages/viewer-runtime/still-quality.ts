import {
  DirectionalLight,
  Matrix4,
  PointLight,
  SpotLight,
  Vector4,
  type Camera,
  type Object3D,
  type Vector3,
} from "three";

/** Limits of one kind of output. Pixel and byte budgets bound the GPU memory of a frame. */
export interface OutputProfile {
  /** Largest drawing buffer scale per axis, and the pixels that buffer may hold. */
  scale: number;
  pixels: number;
  /** Pixels shared by every active mirror; 0 keeps the fixed targets of the viewport. */
  mirrorPixels: number;
  mirrorSamples: number;
  /** Largest growth of a shadow map, and the bytes that all of them may take. */
  shadowScale: number;
  shadowBytes: number;
}
export const outputTiers = {
  live: {
    scale: 1,
    pixels: 0,
    mirrorPixels: 0,
    mirrorSamples: 0,
    shadowScale: 1,
    shadowBytes: 0,
  },
  video: {
    scale: 1.5,
    pixels: 10e6,
    mirrorPixels: 3e6,
    mirrorSamples: 4,
    shadowScale: 2,
    shadowBytes: 256 * 2 ** 20,
  },
  still: {
    scale: 2,
    pixels: 5760 * 3240,
    mirrorPixels: 3840 * 2160,
    mirrorSamples: 4,
    shadowScale: 4,
    shadowBytes: 512 * 2 ** 20,
  },
} satisfies Record<string, OutputProfile>;
export type OutputQuality = keyof typeof outputTiers | OutputProfile;

/** Drawing buffer scale in quarter steps, never below the requested size. */
export function renderScale(
  profile: OutputProfile,
  width: number,
  height: number,
  maxTextureSize: number,
) {
  const scale = Math.min(
    profile.scale,
    Math.sqrt(profile.pixels / (width * height)),
    maxTextureSize / Math.max(width, height),
  );
  return Math.max(1, Math.floor(scale * 4) / 4);
}

/** A reflection is projected over the whole frame, so one texel per output pixel is enough. */
export function mirrorSize(
  profile: OutputProfile,
  width: number,
  height: number,
  count: number,
  maxTextureSize: number,
): [number, number] | null {
  if (!profile.mirrorPixels) return null;
  const scale = Math.min(
    1,
    Math.sqrt(profile.mirrorPixels / (width * height * Math.max(1, count))),
    maxTextureSize / Math.max(width, height),
  );
  return [Math.floor(width * scale), Math.floor(height * scale)];
}

/** Samples of a half float target, or 0 where the GPU cannot multisample it. */
export function supportedSamples(gl: WebGL2RenderingContext, wanted: number) {
  if (
    !gl.getExtension("EXT_color_buffer_float") &&
    !gl.getExtension("EXT_color_buffer_half_float")
  )
    return 0;
  const counts: Int32Array | null = gl.getInternalformatParameter(
    gl.RENDERBUFFER,
    gl.RGBA16F,
    gl.SAMPLES,
  );
  return Math.max(0, ...Array.from(counts ?? []).filter((n) => n <= wanted));
}

const MAX_SHADOW_EDGE = 4096;
/** Colour and depth attachments of three's shadow targets. */
const SHADOW_TEXEL_BYTES = 8;

/** Grows every map by the same factor, so lamps of one scene keep matching penumbras. */
export function shadowSizes(
  profile: OutputProfile,
  lights: { size: number; faces: number }[],
  outputEdge: number,
  maxTextureSize: number,
) {
  const limit = Math.min(MAX_SHADOW_EDGE, maxTextureSize);
  const grown = (factor: number) =>
    lights.map(({ size }) => Math.max(size, Math.min(size * factor, limit)));
  // Small outputs such as thumbnails cannot show a sharper shadow.
  let factor = Math.min(
    profile.shadowScale,
    outputEdge >= 1600 ? 4 : outputEdge >= 800 ? 2 : 1,
  );
  const bytes = () =>
    grown(factor).reduce(
      (sum, size, i) => sum + size ** 2 * lights[i].faces * SHADOW_TEXEL_BYTES,
      0,
    );
  while (factor > 1 && bytes() > profile.shadowBytes) factor /= 2;
  return grown(Math.max(1, factor));
}

/** Part of the frame that a world space polygon covers, 0 to 1. Occluders do not count. */
export function visibleArea(corners: Vector3[], camera: Camera) {
  const clip = new Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  let polygon = corners.map((p) =>
    new Vector4(p.x, p.y, p.z, 1).applyMatrix4(clip),
  );
  const sides: ((p: Vector4) => number)[] = [
    (p) => p.w + p.z,
    (p) => p.w + p.x,
    (p) => p.w - p.x,
    (p) => p.w + p.y,
    (p) => p.w - p.y,
  ];
  for (const side of sides)
    polygon = polygon.flatMap((p, i) => {
      const next = polygon[(i + 1) % polygon.length],
        a = side(p),
        b = side(next);
      const kept = a >= 0 ? [p] : [];
      if (a >= 0 !== b >= 0) kept.push(p.clone().lerp(next, a / (a - b)));
      return kept;
    });
  const twice = polygon.reduce((sum, p, i) => {
    const next = polygon[(i + 1) % polygon.length];
    return sum + (p.x * next.y - next.x * p.y) / (p.w * next.w);
  }, 0);
  return Math.abs(twice) / 8;
}

type ShadowLight = PointLight | SpotLight | DirectionalLight;

/** Larger shadow maps that a light only holds while a capture is being drawn. */
export class CaptureShadows {
  private maps = new Map<
    ShadowLight,
    { size: number; map: ShadowLight["shadow"]["map"] }
  >();
  /** Returns the function that gives every light its own configuration back. */
  raise(
    scene: Object3D,
    profile: OutputProfile,
    outputEdge: number,
    maxTextureSize: number,
  ) {
    const lights: ShadowLight[] = [];
    scene.traverse((o) => {
      if (
        (o instanceof PointLight ||
          o instanceof SpotLight ||
          o instanceof DirectionalLight) &&
        o.castShadow
      )
        lights.push(o);
    });
    const bases = lights.map(({ shadow }) => shadow.mapSize.x);
    const sizes = shadowSizes(
      profile,
      lights.map((light, i) => ({
        size: bases[i],
        faces: light instanceof PointLight ? 6 : 1,
      })),
      outputEdge,
      maxTextureSize,
    );
    lights.forEach((light, i) => {
      const { shadow } = light;
      let held = this.maps.get(light);
      if (held && held.size !== sizes[i]) {
        held.map?.dispose();
        this.maps.delete(light);
        held = undefined;
      }
      if (sizes[i] === bases[i]) return;
      // Three recreates the map of the light on its next ordinary render.
      shadow.dispose();
      shadow.map = held?.map ?? null;
      shadow.mapSize.setScalar(sizes[i]);
    });
    return () =>
      lights.forEach(({ shadow }, i) => {
        if (sizes[i] === bases[i]) return;
        this.maps.set(lights[i], { size: sizes[i], map: shadow.map });
        shadow.map = null;
        shadow.mapSize.setScalar(bases[i]);
      });
  }
  dispose() {
    this.maps.forEach(({ map }) => map?.dispose());
    this.maps.clear();
  }
}
