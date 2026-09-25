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
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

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
export function backdropTexture(color: string) {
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
export function studioLighting(scene: Scene, renderer: WebGLRenderer) {
  const rig = new Group();
  rig.add(new HemisphereLight("#f6f1e7", "#7f897c", 1.15));
  rig.add(new AmbientLight("#ffffff", 0.12));
  const sun = new DirectionalLight("#fff2dd", 2.2);
  sun.position.set(4, 9, 5);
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
  const fill = new DirectionalLight("#dbe6f1", 0.65);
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
  scene.environmentIntensity = 0.3;
  return () => {
    scene.remove(rig);
    sun.shadow.dispose();
    scene.environment = previousEnvironment;
    scene.environmentIntensity = previousIntensity;
    environment.dispose();
  };
}
