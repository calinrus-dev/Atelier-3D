import { getEnvironmentTexture } from "../scene-core/environment-texture";
import {
  Box3,
  Vector3,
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
import { studyGround, sunDirection } from "../scene-core/sunlight";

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
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  rig.add(sun);
  const fill = new DirectionalLight(
    "#dbe6f1",
    !custom && settings.preset === "studio" ? 0.65 * gain : 0,
  );
  fill.position.set(-3, 4, -2);
  rig.add(fill);
  const ground = root && studyGround(root, settings, box);
  if (ground) rig.add(ground.mesh);
  scene.add(rig);
  const room = new RoomEnvironment();
  const generator = new PMREMGenerator(renderer);
  const environment = custom
    ? generator.fromEquirectangular(custom)
    : generator.fromScene(room, 0.06);
  room.dispose();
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
    scene.remove(rig);
    sun.shadow.dispose();
    scene.environment = previousEnvironment;
    scene.environmentIntensity = previousIntensity;
    scene.environmentRotation.copy(previousRotation);
    environment.dispose();
  };
}
