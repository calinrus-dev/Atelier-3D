import {
  AmbientLight,
  DirectionalLight,
  Group,
  HemisphereLight,
  PMREMGenerator,
  type Scene,
  type WebGLRenderer,
  CanvasTexture,
  Color,
  Mesh,
  SRGBColorSpace,
  type Object3D,
} from "three";
import type { Project } from "../document";
import { environments } from "../document/environment";
import { kelvinColor } from "../scene-core/scene-lights";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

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
export function backdropTexture(color: string, settings?: Project["lighting"]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const base = new Color(color);
  const sky = settings?.environment?.sky,
    night = settings?.environment?.preset === "night",
    warm = (settings?.environment?.sunKelvin ?? 5800) < 4200;
  const gradient = sky
    ? context.createLinearGradient(0, 0, 0, 256)
    : context.createRadialGradient(128, 104, 8, 128, 104, 195);
  gradient.addColorStop(
    0,
    sky
      ? night
        ? "#101c36"
        : warm
          ? "#4e6080"
          : "#3c7598"
      : "#" + base.clone().lerp(new Color("#ffffff"), 0.05).getHexString(),
  );
  gradient.addColorStop(
    1,
    sky
      ? night
        ? "#465466"
        : warm
          ? "#c2a185"
          : "#b0c1c0"
      : "#" + base.clone().multiplyScalar(0.8).getHexString(),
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
) {
  const settings = lighting?.environment ?? environments.studio;
  const gain = lighting?.environment ? 20 : 1;
  const rig = new Group();
  rig.add(new HemisphereLight("#f6f1e7", "#7f897c", settings.ambient * gain));
  rig.add(new AmbientLight("#ffffff", settings.ambient * 0.1 * gain));
  const sun = new DirectionalLight(
    kelvinColor(settings.sunKelvin),
    settings.sunIntensity * gain,
  );
  const az = (settings.sunAzimuth * Math.PI) / 180,
    el = (settings.sunElevation * Math.PI) / 180;
  sun.position.set(
    Math.sin(az) * Math.cos(el) * 15,
    Math.sin(el) * 15,
    Math.cos(az) * Math.cos(el) * 15,
  );
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -10,
    right: 10,
    top: 10,
    bottom: -10,
    near: 0.1,
    far: 40,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  rig.add(sun);
  const fill = new DirectionalLight(
    "#dbe6f1",
    settings.preset === "studio" ? 0.65 * gain : 0,
  );
  fill.position.set(-3, 4, -2);
  rig.add(fill);
  scene.add(rig);
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(room, 0.06);
  room.dispose();
  generator.dispose();
  const previousEnvironment = scene.environment;
  const previousIntensity = scene.environmentIntensity;
  scene.environment = environment.texture;
  scene.environmentIntensity = settings.reflections * gain;
  return () => {
    scene.remove(rig);
    sun.shadow.dispose();
    scene.environment = previousEnvironment;
    scene.environmentIntensity = previousIntensity;
    environment.dispose();
  };
}
