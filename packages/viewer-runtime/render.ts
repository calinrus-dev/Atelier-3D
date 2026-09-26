import {
  ACESFilmicToneMapping,
  Box3,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Texture,
} from "three";
import { defaultLighting, type CameraState, type Project } from "../document";
import {
  studioLighting,
  contrastBackdrop,
  backdropTexture,
  sceneExposure,
} from "./lighting";
import { fitDistance } from "../scene-core/legacy/cameraMath";
import { architectureCutaway } from "../scene-core/architecture";
import { disposeSceneShadows } from "../scene-core/scene-lights";
import { isolateScene } from "../scene-core";
import { measurementGraphics, sectionPlanes } from "./precision";
import { applyBehaviors } from "../scene-core/behaviors";
import { mirrorRig } from "./mirrors";
export function fitCamera(root: Object3D, aspect = 1.4): CameraState {
  root.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(root);
  if (bounds.isEmpty())
    return { position: [8, 6, 9], target: [0, 0.8, 0], fov: 38 };
  const center = bounds.getCenter(new Vector3());
  const direction = new Vector3(1, 0.75, 1.15).normalize();
  const distance = fitDistance(
    bounds.getSize(new Vector3()),
    aspect,
    38,
    direction,
  );
  return {
    position: center.clone().addScaledVector(direction, distance).toArray(),
    target: center.toArray(),
    fov: 38,
  };
}
export function orbitCamera(
  camera: CameraState,
  index: number,
  frames: number,
  degrees = 360,
): CameraState {
  const target = new Vector3(...camera.target);
  const offset = new Vector3(...camera.position).sub(target);
  const a =
    degrees === 360
      ? (2 * Math.PI * index) / frames
      : ((index / Math.max(1, frames - 1) - 0.5) * degrees * Math.PI) / 180;
  const x = offset.x * Math.cos(a) + offset.z * Math.sin(a);
  const z = offset.z * Math.cos(a) - offset.x * Math.sin(a);
  return {
    ...camera,
    position: [target.x + x, target.y + offset.y, target.z + z],
  };
}
export class ImageRenderer {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera | OrthographicCamera;
  private disposeLighting: () => void;
  private backdrop: Texture | null;
  private cutaway: boolean;
  time = 0;
  private annotations: ReturnType<typeof measurementGraphics>;
  private mirrors: ReturnType<typeof mirrorRig>;
  constructor(
    public root: Object3D,
    width: number,
    height: number,
    transparent = false,
    lighting: Project["lighting"] = defaultLighting,
  ) {
    this.cutaway = lighting.cutaway ?? true;
    this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: false,
    });
    if (
      width > this.renderer.capabilities.maxTextureSize ||
      height > this.renderer.capabilities.maxTextureSize
    ) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      throw Error("La GPU no admite esta resolución");
    }
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = sceneExposure(lighting);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene = new Scene();
    this.backdrop = transparent
      ? null
      : backdropTexture(contrastBackdrop(root, lighting.background), lighting);
    this.scene.background = this.backdrop;
    this.disposeLighting = studioLighting(this.scene, this.renderer, lighting);
    this.scene.add(root);
    this.mirrors = mirrorRig(root);
    this.renderer.clippingPlanes = sectionPlanes(lighting.section);
    this.annotations = measurementGraphics(root.userData.measurements ?? []);
    this.scene.add(this.annotations.group);
    this.camera = new PerspectiveCamera(38, width / height, 0.02, 1000);
  }
  async warm(camera: CameraState) {
    this.setCamera(camera);
    await this.guard(() => this.renderer.compileAsync(this.scene, this.camera));
    this.renderer.render(this.scene, this.camera);
  }
  private guard<T>(work: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const canvas = this.renderer.domElement;
      const finish = (error?: Error, result?: T) => {
        clearTimeout(timer);
        canvas.removeEventListener("webglcontextlost", lost);
        if (error) reject(error);
        else resolve(result as T);
      };
      const lost = () =>
        finish(
          Error(
            "Se perdió el contexto gráfico durante el render. La edición permanece abierta; reconstruye la vista e inténtalo de nuevo.",
          ),
        );
      const timer = setTimeout(
        () =>
          finish(
            Error(
              "El render no respondió a tiempo. Puedes volver a intentarlo.",
            ),
          ),
        30000,
      );
      canvas.addEventListener("webglcontextlost", lost, { once: true });
      if (this.renderer.getContext().isContextLost()) {
        lost();
        return;
      }
      try {
        work().then(
          (v) => finish(undefined, v),
          (e) => finish(e instanceof Error ? e : Error(String(e))),
        );
      } catch (error) {
        finish(error instanceof Error ? error : Error(String(error)));
      }
    });
  }
  setCamera(c: CameraState, cutaway = this.cutaway) {
    const size = this.renderer.getSize(new Vector2());
    if (c.projection === "orthographic") {
      if (!(this.camera instanceof OrthographicCamera))
        this.camera = new OrthographicCamera();
      const half = (c.verticalSpan ?? 10) / 2;
      this.camera.top = half;
      this.camera.bottom = -half;
      this.camera.left = (-half * size.x) / size.y;
      this.camera.right = -this.camera.left;
      this.camera.near = 0.005;
      this.camera.far = 10000;
      this.camera.up.set(0, 0, -1);
    } else {
      if (!(this.camera instanceof PerspectiveCamera))
        this.camera = new PerspectiveCamera(c.fov, size.x / size.y, 0.02, 1000);
      this.camera.fov = c.fov;
    }
    this.camera.position.set(...c.position);
    this.camera.lookAt(...c.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
    architectureCutaway(this.root, this.camera.position, cutaway);
  }
  draw(c: CameraState, only?: Object3D | Object3D[], cutaway = this.cutaway) {
    applyBehaviors(this.root, this.time);
    if (this.renderer.getContext().isContextLost())
      throw Error("El contexto gráfico del render no está disponible.");
    this.setCamera(c, cutaway);
    const restore = only ? isolateScene(this.root, only) : () => {};
    try {
      this.renderer.render(this.scene, this.camera);
    } finally {
      restore();
    }
    return this.renderer.domElement;
  }
  async png(c: CameraState) {
    this.draw(c);
    const blob = await this.guard(
      () =>
        new Promise<Blob>((resolve, reject) =>
          this.renderer.domElement.toBlob(
            (b) =>
              b
                ? resolve(b)
                : reject(Error("No se pudo capturar el fotograma")),
            "image/png",
          ),
        ),
    );
    return new Uint8Array(await blob.arrayBuffer());
  }
  dispose() {
    this.mirrors.dispose();
    this.scene.remove(this.annotations.group);
    this.annotations.dispose();
    disposeSceneShadows(this.root);
    this.scene.remove(this.root);
    this.disposeLighting();
    this.backdrop?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
