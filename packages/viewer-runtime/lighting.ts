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
  type Texture,
} from "three";
import type { Project } from "../document";
import { environments, type Environment } from "../document/environment";
import { kelvinColor } from "../scene-core/scene-lights";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { studyGround, sunDirection } from "../scene-core/sunlight";
import { exteriorContextRig } from "../scene-core/exterior-context";
import { skyTexture } from "../scene-core/sky-radiance";

/** Lights, reflections and linear backgrounds share this gain; exposure undoes it. */
const sceneGain = (lighting?: Project["lighting"]) =>
  lighting?.environment ? 20 : 1;
export const sceneExposure = (lighting?: Project["lighting"]) =>
  (lighting?.exposure ?? 0.9) / sceneGain(lighting);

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
  if (settings?.environment?.sky)
    return skyTexture(settings.environment, { width: 512, sunDisc: true });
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

/** The procedural sky follows the sun, so only an imported HDR or the studio can turn. */
const environmentTurn = (settings?: Environment, custom?: Texture) =>
  settings?.sky && !custom
    ? 0
    : ((settings?.hdrRotation ?? 0) * Math.PI) / 180;

/** Visible background on the same linear scale as the lights, also behind glass. */
export function applyBackdrop(
  scene: Scene,
  root: Object3D,
  color: string,
  lighting?: Project["lighting"],
) {
  const settings = lighting?.environment;
  const custom = settings?.sky ? getEnvironmentTexture(root) : undefined;
  const texture = custom ?? backdropTexture(color, lighting);
  scene.background = texture;
  scene.backgroundRotation.set(0, environmentTurn(settings, custom), 0);
  // The plain backdrop is an sRGB picture that bypasses exposure.
  scene.backgroundIntensity = settings?.sky
    ? (custom ? (settings.hdrIntensity ?? 1) : 1) * sceneGain(lighting)
    : 1;
  return () => {
    scene.background = null;
    if (!custom) texture.dispose();
  };
}

/** The editor, published viewer and frame renderer share this offline studio. */
export function studioLighting(
  scene: Scene,
  renderer: WebGLRenderer,
  lighting?: Project["lighting"],
  root?: Object3D,
) {
  const settings = lighting?.environment ?? environments.studio;
  const gain = sceneGain(lighting);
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
    const skyMap = skyTexture(settings);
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
  scene.environmentRotation.set(0, environmentTurn(settings, custom), 0);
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
