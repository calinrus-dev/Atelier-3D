import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BoxGeometry,
  Color,
  DataTexture,
  DataUtils,
  FloatType,
  Group,
  HalfFloatType,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  Vector3,
  type EventDispatcher,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from "three";
import { defaultLighting, type Project } from "../packages/document";
import {
  environmentAtHour,
  environments,
  type Environment,
} from "../packages/document/environment";
import { setEnvironmentTexture } from "../packages/scene-core/environment-texture";
import { exteriorContextRig } from "../packages/scene-core/exterior-context";
import { createLiquidNormalMap } from "../packages/scene-core/physical-material";
import { sunDirection } from "../packages/scene-core/sunlight";
import {
  backdropTexture,
  sceneExposure,
  studioLighting,
} from "../packages/viewer-runtime/lighting";
import { ImageRenderer } from "../packages/viewer-runtime/render";

const captured = vi.hoisted(() => ({ ibl: [] as unknown[] }));

// Only the GPU boundary is replaced: everything the scene receives is real.
vi.mock("three", async (original) => {
  const three = await original<typeof import("three")>();
  return {
    ...three,
    WebGLRenderer: class {
      capabilities = { maxTextureSize: 8192 };
      shadowMap = {};
      setSize() {}
      setPixelRatio() {}
      dispose() {}
      forceContextLoss() {}
    },
    PMREMGenerator: class {
      fromEquirectangular(texture: DataTexture) {
        captured.ibl.push(texture);
        return { texture: new three.Texture(), dispose() {} };
      }
      fromScene() {
        return { texture: new three.Texture(), dispose() {} };
      }
      dispose() {}
    },
  };
});

afterEach(() => {
  captured.ibl.length = 0;
});

type Texel = { direction: Vector3; color: Color; luminance: number };

const luminance = (c: Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

/** What the GPU reads from every texel, placed by the inverse of Three's equirectUv. */
function texels(texture: DataTexture): Texel[] {
  const { data, width, height } = texture.image;
  const channel = (i: number) =>
    texture.type === HalfFloatType
      ? DataUtils.fromHalfFloat(data![i])
      : texture.type === FloatType
        ? data![i]
        : data![i] / 255;
  const result: Texel[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4,
        row = (y + 0.5) / height,
        latitude = ((texture.flipY ? 1 - row : row) - 0.5) * Math.PI,
        longitude = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
      const color = new Color(channel(i), channel(i + 1), channel(i + 2));
      if (texture.colorSpace === SRGBColorSpace) color.convertSRGBToLinear();
      result.push({
        color,
        luminance: luminance(color),
        direction: new Vector3(
          Math.cos(latitude) * Math.cos(longitude),
          Math.sin(latitude),
          Math.cos(latitude) * Math.sin(longitude),
        ),
      });
    }
  return result;
}

const nearest = (all: Texel[], direction: Vector3) =>
  all.reduce((a, b) =>
    b.direction.dot(direction) > a.direction.dot(direction) ? b : a,
  );
const brightest = (all: Texel[]) =>
  all.reduce((a, b) => (b.luminance > a.luminance ? b : a));
const degrees = (a: Vector3, b: Vector3) => MathUtils.radToDeg(a.angleTo(b));

const skyLighting = (environment: Environment): Project["lighting"] => ({
  ...defaultLighting,
  environment: { ...environment, sky: true },
});
const background = (environment: Environment) =>
  backdropTexture("#626f69", skyLighting(environment)) as DataTexture;

function reflected(environment: Environment, root?: Object3D) {
  const scene = new Scene();
  const release = studioLighting(
    scene,
    {} as WebGLRenderer,
    skyLighting(environment),
    root,
  );
  const intensity = scene.environmentIntensity;
  const rotation = scene.environmentRotation.y;
  release();
  return { map: captured.ibl.at(-1) as DataTexture, intensity, rotation };
}

function room() {
  const root = new Group();
  root.add(
    new Mesh(
      new BoxGeometry(5, 2.7, 4).translate(0, 1.35, 0),
      new MeshStandardMaterial(),
    ),
  );
  root.updateMatrixWorld(true);
  return root;
}

function hdr() {
  const texture = new DataTexture(
    new Float32Array(64 * 32 * 4).fill(1),
    64,
    32,
    RGBAFormat,
    FloatType,
  );
  texture.colorSpace = LinearSRGBColorSpace;
  return texture;
}

describe("sky orientation and encoding (defect 1)", () => {
  it.each([
    ["day", environments.day],
    ["evening", environments.evening],
    ["studio", environments.studio],
    ["17:00", environmentAtHour(17)],
    ["high sun", { ...environments.day, sunAzimuth: -45, sunElevation: 80 }],
  ])("shows the sun where the directional light comes from: %s", (_, env) => {
    const peak = brightest(texels(background(env)));
    expect(degrees(peak.direction, sunDirection(env))).toBeLessThanOrEqual(2);
  });

  it("puts the blue zenith overhead, the ground below and a brighter horizon", () => {
    const all = texels(background(environments.day));
    const zenith = nearest(all, new Vector3(0, 1, 0));
    const nadir = nearest(all, new Vector3(0, -1, 0));
    // Opposite the sun, so its halo cannot decide the comparison.
    const away = sunDirection(environments.day).setY(0).normalize().negate();
    const horizon = nearest(all, away.setY(0.02).normalize());
    // Scene-linear values of the authored #2566a8, with no second sRGB decode.
    expect(zenith.color.r).toBeGreaterThan(0.01);
    expect(zenith.color.r).toBeLessThan(0.06);
    expect(zenith.color.g).toBeGreaterThan(0.1);
    expect(zenith.color.g).toBeLessThan(0.2);
    expect(zenith.color.b).toBeGreaterThan(0.3);
    expect(zenith.color.b).toBeLessThan(0.5);
    expect(zenith.color.b).toBeGreaterThan(zenith.color.g * 2);
    expect(zenith.color.g).toBeGreaterThan(zenith.color.r * 2);
    expect(nadir.color.r).toBeGreaterThan(nadir.color.b);
    expect(horizon.luminance).toBeGreaterThan(zenith.luminance * 2);
  });

  it("uploads linear, filtered HDR radiance", () => {
    const sky = background(environments.day);
    expect(sky.colorSpace).toBe(LinearSRGBColorSpace);
    expect([FloatType, HalfFloatType]).toContain(sky.type);
    expect(sky.magFilter).toBe(LinearFilter);
    expect(sky.minFilter).not.toBe(NearestFilter);
    expect(brightest(texels(sky)).luminance).toBeGreaterThan(5);
  });

  it("keeps the solar disc out of the reflected light and the sky in it", () => {
    const sun = sunDirection(environments.day);
    const { map } = reflected(environments.day);
    const visible = texels(background(environments.day));
    const lit = texels(map);
    const halo = nearest(lit, sun);
    expect(nearest(visible, sun).luminance).toBeGreaterThan(5);
    expect(brightest(lit).luminance).toBeLessThan(1.5);
    // The halo stays, so reflections still know where the sun is.
    const mirrored = nearest(lit, sun.clone().multiply(new Vector3(-1, 1, -1)));
    expect(halo.luminance).toBeGreaterThan(mirrored.luminance);
    // Away from the sun both maps are the same function.
    for (const direction of [
      new Vector3(0, 1, 0),
      new Vector3(-1, 0.4, 0.2).normalize(),
      new Vector3(0, -1, 0),
    ]) {
      const a = nearest(visible, direction).color,
        b = nearest(lit, direction).color;
      for (const key of ["r", "g", "b"] as const)
        expect(Math.abs(a[key] - b[key])).toBeLessThan(0.03);
    }
  });

  it("ignores a leftover HDR rotation, which the sun does not follow", () => {
    const env = { ...environments.day, hdrRotation: 90 };
    expect(reflected(env).rotation).toBe(0);
    const root = room();
    setEnvironmentTexture(root, hdr());
    expect(reflected(env, root).rotation).toBeCloseTo(Math.PI / 2);
  });
});

describe("sky radiometric scale (defect 2)", () => {
  const render = (root: Object3D) => {
    const lighting = skyLighting(environments.day)!;
    const image = new ImageRenderer(root, 64, 64, false, lighting);
    const result = {
      intensity: image.scene.backgroundIntensity,
      colorSpace: (image.scene.background as Texture).colorSpace,
      // Transmission samples the scene before exposure, so this is what glass shows.
      shown: image.scene.backgroundIntensity * sceneExposure(lighting),
      exposure: lighting.exposure,
    };
    image.dispose();
    return result;
  };

  it("shares the gain of the lights and of an imported HDR", () => {
    const procedural = render(room());
    const root = room();
    setEnvironmentTexture(root, hdr());
    const imported = render(root);
    expect(procedural.shown / procedural.exposure).toBeCloseTo(1, 5);
    expect(procedural.intensity / imported.intensity).toBeCloseTo(1, 5);
    // A linear background is tone mapped; an sRGB one bypasses exposure.
    expect(procedural.colorSpace).toBe(LinearSRGBColorSpace);
  });
});

describe("exterior context (defect 18)", () => {
  const kinds = ["garden", "courtyard", "urban"] as const;
  const rigOf = (exteriorContext: (typeof kinds)[number]) =>
    exteriorContextRig(room(), { ...environments.day, exteriorContext })!;
  const groundMap = (group: Object3D) => {
    let map: DataTexture | undefined;
    group.traverse((o) => {
      if (o instanceof Mesh && o.material.map) map = o.material.map;
    });
    return map!;
  };

  it.each(kinds)("releases every GPU resource it creates: %s", (kind) => {
    const rig = rigOf(kind);
    const created = new Set<EventDispatcher<{ dispose: object }>>();
    let instanced = 0;
    rig.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      created.add(o.geometry).add(o.material);
      if (o.material.map) created.add(o.material.map);
      if (o instanceof InstancedMesh) {
        instanced++;
        created.add(o as unknown as EventDispatcher<{ dispose: object }>);
      }
    });
    const released = new Set<unknown>();
    for (const resource of created)
      resource.addEventListener("dispose", () => released.add(resource));
    rig.dispose();
    expect(instanced).toBe(kind === "urban" ? 3 : 2);
    expect(released.size).toBe(created.size);
  });

  it("encodes the garden ground as the authored colour", () => {
    const map = groundMap(rigOf("garden").group);
    const data = map.image.data as Uint8Array;
    const mean = [0, 0, 0];
    for (let i = 0; i < data.length; i++)
      if (i % 4 < 3) mean[i % 4] += data[i] / (data.length / 4);
    expect(map.colorSpace).toBe(SRGBColorSpace);
    [0x5d, 0x73, 0x48].forEach((channel, i) =>
      expect(Math.abs(mean[i] - channel)).toBeLessThanOrEqual(3),
    );
  });

  it("filters the repeated ground and water maps at a distance", () => {
    for (const map of [
      groundMap(rigOf("garden").group),
      createLiquidNormalMap(32),
    ]) {
      expect(map.generateMipmaps).toBe(true);
      expect(map.minFilter).toBe(LinearMipmapLinearFilter);
      expect(map.magFilter).toBe(LinearFilter);
    }
  });
});
