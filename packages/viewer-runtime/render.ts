import { t as uiText } from "../i18n";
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
} from "three";
import { defaultLighting, type CameraState, type Project } from "../document";
import {
  studioLighting,
  contrastBackdrop,
  applyBackdrop,
  sceneExposure,
} from "./lighting";
import { fitDistance } from "../scene-core/camera-math";
import { architectureCutaway } from "../scene-core/architecture";
import { disposeSceneShadows } from "../scene-core/scene-lights";
import { isolateScene } from "../scene-core";
import { measurementGraphics, sectionPlanes } from "./precision";
import { applyBehaviors } from "../scene-core/behaviors";
import { mirrorRig } from "./mirrors";
import { sectionCaps } from "../scene-core/section";
import {
  CaptureShadows,
  mirrorSize,
  outputTiers,
  renderScale,
  supportedSamples,
  type OutputQuality,
} from "./still-quality";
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
  private disposeBackdrop?: () => void;
  private cutaway: boolean;
  cutawayMask?: Set<Object3D>;
  private bounds = new Box3();
  time = 0;
  behaviorOverrides?: Map<string, boolean>;
  behaviorProgress?: Map<string, number>;
  private annotations: ReturnType<typeof measurementGraphics>;
  private mirrors: ReturnType<typeof mirrorRig>;
  private caps: ReturnType<typeof sectionCaps>;
  private shadows = new CaptureShadows();
  /** The browser may grant a smaller drawing buffer than the one requested. */
  private clamped = false;
  /** Holds the reduced frame when the drawing buffer is larger than the output. */
  private output?: CanvasRenderingContext2D;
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
      throw Error(uiText("La GPU no admite esta resolución"));
    }
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = sceneExposure(lighting);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene = new Scene();
    if (!transparent)
      this.disposeBackdrop = applyBackdrop(
        this.scene,
        root,
        contrastBackdrop(root, lighting.background),
        lighting,
      );
    this.disposeLighting = studioLighting(
      this.scene,
      this.renderer,
      lighting,
      root,
    );
    this.scene.add(root);
    this.bounds.setFromObject(root);
    this.mirrors = mirrorRig(root);
    this.renderer.clippingPlanes = sectionPlanes(lighting.section);
    this.caps = sectionCaps(root, lighting.section);
    this.scene.add(this.caps.group);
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
            uiText(
              "Se perdió el contexto gráfico durante el render. La edición permanece abierta; reconstruye la vista e inténtalo de nuevo.",
            ),
          ),
        );
      const timer = setTimeout(
        () =>
          finish(
            Error(
              uiText(
                "El render no respondió a tiempo. Puedes volver a intentarlo.",
              ),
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
    const extent = this.bounds.getSize(new Vector3()).length(),
      distance = this.camera.position.distanceTo(
        this.bounds.getCenter(new Vector3()),
      );
    this.camera.far = Math.max(20, distance + extent * 1.5);
    this.camera.near =
      this.camera instanceof OrthographicCamera
        ? 0.01
        : Math.max(0.025, Math.min(2, (distance - extent) * 0.05));
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
    architectureCutaway(
      this.root,
      this.camera.position,
      this.cutawayMask ? false : cutaway,
    );
    this.cutawayMask?.forEach((o) => {
      o.visible = false;
    });
    this.caps.update();
  }
  private resize(wanted: number): number {
    const { renderer } = this,
      scale = this.clamped ? 1 : wanted;
    if (renderer.getPixelRatio() === scale) return scale;
    renderer.setPixelRatio(scale);
    const gl = renderer.getContext(),
      { width, height } = renderer.domElement;
    if (
      scale === 1 ||
      (gl.drawingBufferWidth >= width && gl.drawingBufferHeight >= height)
    )
      return scale;
    this.clamped = true;
    return this.resize(1);
  }
  /** The frame at the requested size. Video quality by default, since films draw every frame. */
  draw(
    c: CameraState,
    only?: Object3D | Object3D[],
    cutaway = this.cutaway,
    quality: OutputQuality = "video",
  ) {
    applyBehaviors(
      this.root,
      this.time,
      this.behaviorOverrides,
      this.behaviorProgress,
    );
    const { renderer, annotations, mirrors } = this;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (gl.isContextLost())
      throw Error(uiText("El contexto gráfico del render no está disponible."));
    const profile =
        typeof quality === "string" ? outputTiers[quality] : quality,
      { x: width, y: height } = renderer.getSize(new Vector2()),
      { maxTextureSize } = renderer.capabilities;
    const scale = this.resize(
      renderScale(profile, width, height, maxTextureSize),
    );
    this.setCamera(c, cutaway);
    const restore = only ? isolateScene(this.root, only) : () => {};
    const restoreShadows = this.shadows.raise(
      this.scene,
      profile,
      Math.max(width, height),
      maxTextureSize,
    );
    // Lines are one device pixel wide: they are drawn over the reduced frame.
    const overlay = scale > 1 && annotations.group.children.length > 0;
    try {
      this.caps.update();
      mirrors.update(
        this.camera,
        mirrorSize(profile, width, height, mirrors.count, maxTextureSize),
        mirrors.count && supportedSamples(gl, profile.mirrorSamples),
      );
      // Rough glass blurs by texels, so its buffer keeps the output size.
      renderer.transmissionResolutionScale = 1 / scale;
      annotations.group.visible = !overlay;
      renderer.render(this.scene, this.camera);
    } finally {
      annotations.group.visible = true;
      renderer.transmissionResolutionScale = 1;
      restoreShadows();
      restore();
      this.caps.update();
    }
    return scale > 1 ? this.reduce(scale, overlay) : renderer.domElement;
  }
  private reduce(scale: number, overlay: boolean) {
    const { renderer } = this,
      { x: width, y: height } = renderer.getSize(new Vector2());
    this.output ??= document.createElement("canvas").getContext("2d")!;
    const context = this.output,
      { canvas } = context;
    // Assigning the size also clears the previous frame.
    canvas.width = width;
    canvas.height = height;
    context.imageSmoothingQuality = "high";
    context.drawImage(renderer.domElement, 0, 0, width, height);
    if (overlay) {
      renderer.setPixelRatio(1);
      renderer.render(this.annotations.group, this.camera);
      context.drawImage(renderer.domElement, 0, 0);
      renderer.setPixelRatio(scale);
    }
    return canvas;
  }
  async png(c: CameraState, quality: OutputQuality = "still") {
    const frame = this.draw(c, undefined, undefined, quality);
    const blob = await this.guard(
      () =>
        new Promise<Blob>((resolve, reject) =>
          frame.toBlob(
            (b) =>
              b
                ? resolve(b)
                : reject(Error(uiText("No se pudo capturar el fotograma"))),
            "image/png",
          ),
        ),
    );
    return new Uint8Array(await blob.arrayBuffer());
  }
  dispose() {
    this.caps.dispose();
    this.mirrors.dispose();
    this.scene.remove(this.annotations.group);
    this.annotations.dispose();
    this.shadows.dispose();
    if (this.output) this.output.canvas.width = this.output.canvas.height = 1;
    disposeSceneShadows(this.root);
    this.scene.remove(this.root);
    this.disposeLighting();
    this.disposeBackdrop?.();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
