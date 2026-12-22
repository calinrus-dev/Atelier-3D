import { getEnvironmentTexture } from "../scene-core/environment-texture";
import {
  Box3,
  Vector3,
  AmbientLight,
  DataTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  Group,
  HemisphereLight,
  PMREMGenerator,
  RGBAFormat,
  UnsignedByteType,
  type Scene,
  type WebGLRenderer,
  CanvasTexture,
  Color,
  Mesh,
  SRGBColorSpace,
  type Object3D,
} from "three";
import type { Project } from "../document";
import { environments, type Environment } from "../document/environment";
import { kelvinColor } from "../scene-core/scene-lights";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { studyGround, sunDirection } from "../scene-core/sunlight";
import { exteriorContextRig } from "../scene-core/exterior-context";

export const sceneExposure = (lighting?: Project["lighting"]) =>
  (lighting?.exposure ?? 0.9) * (lighting?.environment ? 0.05 : 1);

export function contrastBackdrop(root: Object3D, background: string) {
  if (background !== "auto") return background;
  let lightness = 0,
    count = 0;
  root.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    for (const material of Array.isArray(o.material)
      ? o.material
      : [o.material]) {
      if ("color" in material && material.color instanceof Color) {
        lightness +=
          material.color.r * 0.2126 +
          material.color.g * 0.7152 +
          material.color.b * 0.0722;
        count++;
      }
    }
  });
  return count && lightness / count < 0.16 ? "#aab2ac" : "#626f69";
}
/** Physically parameterized atmospheric sky equirectangular map synced to sun direction and Kelvin. */
export function atmosphericSkyTexture(
  env: Environment,
  width = 256,
  height = 128,
): DataTexture {
  const data = new Uint8Array(width * height * 4);
  const sunDir = sunDirection(env).normalize();
  const sunColor = new Color(kelvinColor(env.sunKelvin));
  const night = env.preset === "night" || env.sunElevation <= 1;
  const dusk = !night && (env.sunElevation < 18 || env.sunKelvin < 4300);

  const zenith = new Color(
    night ? "#081226" : dusk ? "#2b426b" : "#2566a8",
  );
  const horizon = new Color(
    night ? "#1a2840" : dusk ? "#e49d6b" : "#cfe0ea",
  );
  const ground = new Color(
    night ? "#10141c" : dusk ? "#594c42" : "#7c7b72",
  );
  const dir = new Vector3();
  const pixel = new Color();

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const phi = v * Math.PI; // 0 = zenith, PI = nadir
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const theta = u * Math.PI * 2 - Math.PI;
      dir.set(sinPhi * Math.sin(theta), cosPhi, sinPhi * Math.cos(theta));

      if (dir.y >= 0) {
        const t = Math.pow(dir.y, 0.45);
        pixel.copy(horizon).lerp(zenith, t);
        if (!night && env.sunIntensity > 0) {
          const sunCos = Math.max(0, dir.dot(sunDir));
          const mieHalo = Math.pow(sunCos, dusk ? 6 : 14) * (dusk ? 0.55 : 0.35);
          const sunDisc = Math.pow(sunCos, 900) * 3.5;
          pixel.r = Math.min(1, pixel.r + sunColor.r * (mieHalo + sunDisc));
          pixel.g = Math.min(1, pixel.g + sunColor.g * (mieHalo + sunDisc));
          pixel.b = Math.min(1, pixel.b + sunColor.b * (mieHalo + sunDisc));
        }
      } else {
        const g = Math.min(1, Math.pow(-dir.y, 0.35));
        pixel.copy(horizon).lerp(ground, g);
      }

      const idx = (y * width + x) * 4;
      data[idx] = Math.round(Math.min(1, Math.max(0, pixel.r)) * 255);
      data[idx + 1] = Math.round(Math.min(1, Math.max(0, pixel.g)) * 255);
      data[idx + 2] = Math.round(Math.min(1, Math.max(0, pixel.b)) * 255);
      data[idx + 3] = 255;
    }
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function backdropTexture(color: string, settings?: Project["lighting"]) {
  if (settings?.environment?.sky)
    return atmosphericSkyTexture(settings.environment);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const base = new Color(color);
  const gradient = context.createRadialGradient(128, 104, 8, 128, 104, 195);
  gradient.addColorStop(
    0,
    "#" + base.clone().lerp(new Color("#ffffff"), 0.05).getHexString(),
  );
  gradient.addColorStop(
    1,
    "#" + base.clone().multiplyScalar(0.8).getHexString(),
  );
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The editor, published viewer and frame renderer share this offline studio. */
export function studioLighting(
  scene: Scene,
  renderer: WebGLRenderer,
  lighting?: Project["lighting"],
  root?: Object3D,
) {
  const settings = lighting?.environment ?? environments.studio;
  const gain = lighting?.environment ? 20 : 1;
  const rig = new Group();
  const custom = getEnvironmentTexture(root);
  const ambient =
    root?.userData.lightmapsApplied || custom ? 0 : settings.ambient;
  rig.add(new HemisphereLight("#f6f1e7", "#7f897c", ambient * gain));
  rig.add(new AmbientLight("#ffffff", ambient * 0.1 * gain));
  const sun = new DirectionalLight(
    kelvinColor(settings.sunKelvin),
    settings.sunIntensity * gain,
  );
  sun.position.copy(sunDirection(settings));
  const box = root ? new Box3().setFromObject(root) : new Box3();
  const center = box.isEmpty() ? new Vector3() : box.getCenter(new Vector3());
  const radius = box.isEmpty()
    ? 10
    : Math.max(3, box.getSize(new Vector3()).length() * 0.55);
  sun.position
    .normalize()
    .multiplyScalar(radius * 2 + 5)
    .add(center);
  sun.target.position.copy(center);
  rig.add(sun.target);
  sun.castShadow = settings.sunIntensity > 0;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    near: 0.1,
    far:
      radius * 4 +
      10 +
      (settings.studyGround && !box.isEmpty()
        ? (box.max.y - box.min.y) /
          Math.sin((Math.max(5, settings.sunElevation) * Math.PI) / 180)
        : 0),
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.015;
  sun.shadow.radius = 2.5;
  rig.add(sun);
  const fill = new DirectionalLight(
    "#dbe6f1",
    !custom && settings.preset === "studio" ? 0.65 * gain : 0,
  );
  fill.position.set(-3, 4, -2);
  rig.add(fill);
  const ground = root && studyGround(root, settings, box);
  if (ground) rig.add(ground.mesh);
  const exterior = root && exteriorContextRig(root, settings, box);
  if (exterior) rig.add(exterior.group);
  scene.add(rig);
  const generator = new PMREMGenerator(renderer);
  let environment;
  if (custom) {
    environment = generator.fromEquirectangular(custom);
  } else if (settings.sky) {
    const skyMap = atmosphericSkyTexture(settings, 256, 128);
    environment = generator.fromEquirectangular(skyMap);
    skyMap.dispose();
  } else {
    const room = new RoomEnvironment();
    environment = generator.fromScene(room, 0.06);
    room.dispose();
  }
  generator.dispose();
  const previousEnvironment = scene.environment;
  const previousIntensity = scene.environmentIntensity;
  scene.environment = environment.texture;
  const previousRotation = scene.environmentRotation.clone();
  scene.environmentRotation.set(
    0,
    ((settings.hdrRotation ?? 0) * Math.PI) / 180,
    0,
  );
  scene.environmentIntensity =
    (custom ? (settings.hdrIntensity ?? 1) : settings.reflections) * gain;
  return () => {
    ground?.dispose();
    exterior?.dispose();
    scene.remove(rig);
    sun.shadow.dispose();
    scene.environment = previousEnvironment;
    scene.environmentIntensity = previousIntensity;
    scene.environmentRotation.copy(previousRotation);
    environment.dispose();
  };
}
