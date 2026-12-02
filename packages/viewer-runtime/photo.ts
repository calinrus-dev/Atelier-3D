import { t as uiText } from "../i18n";
import { getEnvironmentTexture } from "../scene-core/environment-texture";
import {
  ACESFilmicToneMapping,
  Box3,
  Color,
  DirectionalLight,
  InstancedMesh,
  InterleavedBufferAttribute,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type Material,
  type Texture,
} from "three";
import { WebGLPathTracer, GradientEquirectTexture } from "three-gpu-pathtracer";
import { GenerateMeshBVHWorker } from "three-mesh-bvh/worker";
import { type CameraState, type Project, type SceneNode } from "../document";
import { environments } from "../document/environment";
import { studyGround, sunDirection } from "../scene-core/sunlight";
import { kelvinColor } from "../scene-core/scene-lights";
import { applyBehaviors } from "../scene-core/behaviors";
import { architectureCutaway } from "../scene-core/architecture";
import { contrastBackdrop, sceneExposure } from "./lighting";
import { clippedGeometry, cutPlane, sectionCaps } from "../scene-core/section";
import {
  buildRadianceGuide,
  type GuideScene,
  type GuideStats,
} from "./radiance-guide";
import { configurePhotoSampling } from "./guiding-shader";

export type PhotoProgress = {
  stage: "prepare" | "render";
  samples: number;
  seconds: number;
  fraction: number;
};
export type PhotoOptions = {
  width: number;
  height: number;
  bounces: number;
  textureSize: number;
  guiding?: Project["photoSampling"];
  seed?: number;
};
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
function validateSize(width: number, height: number) {
  if (
    ![width, height].every((n) => Number.isInteger(n) && n >= 64 && n <= 4096)
  )
    throw Error(
      uiText("La captura admite dimensiones entre 64 y 4096 píxeles."),
    );
}

/** Owns only the derived render, never the editor's GPU objects or source assets. */
export class PhotoRenderer {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera!: PerspectiveCamera | OrthographicCamera;
  readonly warnings: string[] = [];
  private tracer!: WebGLPathTracer;
  private worker?: GenerateMeshBVHWorker;
  private environment!: Texture;
  private releases: (() => void)[] = [];
  private disposed = false;
  private lost = false;
  private prepared = false;
  private preparing = false;
  private rendering = false;
  private preparationRuns = 0;
  readonly guidingStats: GuideStats = {
    active: false,
    prepareMs: 0,
    rays: 0,
    probes: 0,
    directionalBins: 0,
    emitterPoints: 0,
    emitterVisibilityRays: 0,
  };
  get preparationCount() {
    return this.preparationRuns;
  }
  private completedGpuTile = false;
  // Cold driver compilation can continue inside the very first draw. Keep the
  // larger experimental budget shared between compilation and that first fence.
  private get firstTileBudgetMs() {
    return this.options.guiding === "radiance-cache" ? 180000 : 90000;
  }
  private shaderFailed = false;
  readonly started = performance.now();
  constructor(
    readonly root: Object3D,
    camera: CameraState,
    readonly options: PhotoOptions,
    lighting: Project["lighting"],
  ) {
    validateSize(options.width, options.height);
    if (
      options.seed !== undefined &&
      (!Number.isInteger(options.seed) ||
        options.seed < 0 ||
        options.seed > 0x7fffffff)
    )
      throw RangeError("seed");
    this.options = { ...options };
    this.renderer = new WebGLRenderer({
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    try {
      if (
        !this.renderer.extensions.has("EXT_color_buffer_float") ||
        options.width > this.renderer.capabilities.maxTextureSize ||
        options.height > this.renderer.capabilities.maxTextureSize
      ) {
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        throw Error(
          uiText(
            "La GPU no admite esta captura progresiva. Puedes usar Exportar PNG.",
          ),
        );
      }
      this.renderer.setPixelRatio(1);
      if (options.guiding === "radiance-cache") {
        this.renderer.debug.checkShaderErrors = true;
        this.renderer.debug.onShaderError = () => {
          this.shaderFailed = true;
        };
      }
      this.renderer.setSize(options.width, options.height, false);
      this.renderer.outputColorSpace = SRGBColorSpace;
      this.renderer.toneMapping = ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = sceneExposure(lighting);
      this.renderer.domElement.addEventListener(
        "webglcontextlost",
        this.onLost,
      );
      this.camera =
        camera.projection === "orthographic"
          ? new OrthographicCamera(
              (-(camera.verticalSpan ?? 10) * options.width) /
                options.height /
                2,
              ((camera.verticalSpan ?? 10) * options.width) /
                options.height /
                2,
              (camera.verticalSpan ?? 10) / 2,
              -(camera.verticalSpan ?? 10) / 2,
              0.005,
              10000,
            )
          : new PerspectiveCamera(
              camera.fov,
              options.width / options.height,
              0.02,
              1000,
            );
      if (this.camera instanceof OrthographicCamera)
        this.camera.up.set(0, 0, -1);
      this.camera.position.fromArray(camera.position);
      this.camera.lookAt(...camera.target);
      this.camera.updateMatrixWorld(true);
      const settings = lighting?.environment ?? environments.studio,
        gain = lighting?.environment ? 20 : 1;
      const gradient = new GradientEquirectTexture(256);
      this.environment = gradient;
      gradient.topColor.set(
        settings.preset === "night" ? "#182943" : "#d8e7f3",
      );
      gradient.bottomColor.set(
        settings.preset === "night" ? "#111620" : "#96958a",
      );
      gradient.update();
      const custom = getEnvironmentTexture(root);
      if (custom) {
        gradient.dispose();
        this.environment = custom.clone();
      }
      this.scene.environment = this.environment;
      this.scene.environmentIntensity =
        (custom ? (settings.hdrIntensity ?? 1) : settings.ambient) * gain;
      this.scene.environmentRotation.set(
        0,
        ((settings.hdrRotation ?? 0) * Math.PI) / 180,
        0,
      );
      this.scene.backgroundRotation.copy(this.scene.environmentRotation);
      this.scene.backgroundIntensity = custom
        ? (settings.hdrIntensity ?? 1) * gain
        : 1;
      this.scene.background = settings.sky
        ? this.environment
        : new Color(contrastBackdrop(root, lighting?.background ?? "auto"));
      const sun = new DirectionalLight(
        kelvinColor(settings.sunKelvin),
        settings.sunIntensity * gain,
      );
      sun.position.copy(sunDirection(settings)).multiplyScalar(15);
      this.scene.add(sun);
      const ground = studyGround(root, settings);
      if (ground) {
        this.scene.add(ground.mesh);
        this.releases.push(ground.dispose);
      }
      this.scene.add(root);
      applyBehaviors(root, 0);
      architectureCutaway(
        root,
        this.camera.position,
        lighting?.cutaway ?? true,
      );
      this.prepareGeometry();
      this.addMirrors();
      if (lighting?.section?.enabled) {
        const caps = sectionCaps(root, lighting.section),
          plane = cutPlane(lighting.section);
        caps.update();
        this.scene.add(caps.group);
        this.releases.push(caps.dispose);
        root.updateMatrixWorld(true);
        root.traverse((o) => {
          if (!(o instanceof Mesh)) return;
          const geometry = clippedGeometry(
            o.geometry,
            plane.clone().applyMatrix4(o.matrixWorld.clone().invert()),
          );
          o.geometry = geometry;
          this.releases.push(() => geometry.dispose());
        });
      }
      this.tracer = new WebGLPathTracer(this.renderer);
      this.tracer.bounces = Math.min(16, Math.max(2, options.bounces));
      this.tracer.transmissiveBounces = 10;
      // Keep each draw small enough for a laptop GPU's watchdog even when
      // most pixels hit an interior with several lights and indirect bounces.
      this.tracer.tiles.set(
        Math.ceil(options.width / 192),
        Math.ceil(options.height / 192),
      );
      this.tracer.textureSize.set(options.textureSize, options.textureSize);
      this.tracer.minSamples = 1;
      this.tracer.renderDelay = 0;
      this.tracer.fadeDuration = 0;
      this.tracer.rasterizeScene = false;
      this.tracer.filterGlossyFactor = 0.25;
      this.worker = new GenerateMeshBVHWorker();
      this.tracer.setBVHWorker(this.worker);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  private onLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
  };
  private check() {
    if (this.disposed) throw Error(uiText("La captura está cerrada."));
    if (this.shaderFailed)
      throw Error(
        uiText(
          "La GPU no pudo compilar el guiado de caminos. Selecciona el muestreo estándar.",
        ),
      );
    if (this.lost || this.renderer.getContext().isContextLost())
      throw Error(
        uiText(
          "Se perdió el contexto gráfico. El proyecto se conserva; vuelve a preparar la captura.",
        ),
      );
  }
  private releaseWorker() {
    // WorkerBase.dispose is not idempotent. Cancellation and teardown can race.
    const worker = this.worker;
    this.worker = undefined;
    worker?.dispose();
  }
  private async drainGpu(signal: AbortSignal, firstTileDeadline: number) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) {
      this.check();
      throw Error(
        uiText(
          "La GPU no admite esta captura progresiva. Puedes usar Exportar PNG.",
        ),
      );
    }
    gl.flush();
    const started = performance.now();
    try {
      for (;;) {
        this.check();
        // There is no completed preview to preserve during the initial draw.
        // Let cancellation release this context instead of waiting for a slow
        // driver's compilation deadline.
        if (!this.completedGpuTile) signal.throwIfAborted();
        const result = gl.clientWaitSync(fence, 0, 0);
        if (
          result === gl.ALREADY_SIGNALED ||
          result === gl.CONDITION_SATISFIED
        ) {
          this.completedGpuTile = true;
          return;
        }
        // Drivers can defer shader compilation until the first actual draw.
        // Keep that first tile under the preparation budget; subsequent tiles
        // retain the shorter deadline and the same queue backpressure.
        const deadline = this.completedGpuTile
          ? started + 15000
          : firstTileDeadline;
        if (result === gl.WAIT_FAILED || performance.now() > deadline)
          throw Error(
            uiText(
              "La GPU no pudo preparar la captura a tiempo. Reduce la calidad o usa PNG.",
            ),
          );
        await new Promise((resolve) => setTimeout(resolve, 8));
      }
    } finally {
      gl.deleteSync(fence);
    }
  }
  private prepareGeometry() {
    const instances: InstancedMesh[] = [],
      unsupported = new Set<string>();
    this.root.traverse((o) => {
      if (o.userData.atelierRuntime) {
        o.visible = false;
        return;
      }
      if (o instanceof InstancedMesh) instances.push(o);
      if (!(o instanceof Mesh)) return;
      if (
        Object.values(o.geometry.attributes).some(
          (a) => a instanceof InterleavedBufferAttribute,
        )
      ) {
        const geometry = o.geometry.clone();
        for (const [name, attribute] of Object.entries(o.geometry.attributes)) {
          if (!(attribute instanceof InterleavedBufferAttribute)) continue;
          const values = new Float32Array(attribute.count * attribute.itemSize);
          for (let i = 0; i < attribute.count; i++)
            for (let j = 0; j < attribute.itemSize; j++)
              values[i * attribute.itemSize + j] = attribute.getComponent(i, j);
          geometry.setAttribute(
            name,
            new Float32BufferAttribute(values, attribute.itemSize),
          );
        }
        o.geometry = geometry;
        this.releases.push(() => geometry.dispose());
      }
      const adapt = (m: Material) => {
        if (m instanceof MeshStandardMaterial) return m;
        if (m instanceof MeshBasicMaterial) {
          const physical = new MeshPhysicalMaterial({
            color: m.color,
            map: m.map,
            side: m.side,
            transparent: m.transparent,
            opacity: m.opacity,
            alphaTest: m.alphaTest,
          });
          this.releases.push(() => physical.dispose());
          this.warnings.push(
            "Un material sin iluminación se ha adaptado a material físico.",
          );
          return physical;
        }
        unsupported.add(m.type);
        return m;
      };
      o.material = Array.isArray(o.material)
        ? o.material.map(adapt)
        : adapt(o.material);
    });
    if (unsupported.size)
      throw Error(
        uiText(
          "Materiales sin conversión de foto: {0}. Usa PNG o sustituye su acabado.",
          [[...unsupported].join(", ")],
        ),
      );
    for (const instance of instances) {
      if (instance.count > 10000)
        throw Error(
          uiText("Demasiadas instancias para preparar esta captura."),
        );
      for (let i = 0; i < instance.count; i++) {
        const mesh = new Mesh(instance.geometry, instance.material),
          matrix = new Matrix4();
        if (instance.instanceColor) {
          const tint = new Color();
          instance.getColorAt(i, tint);
          const tinted = (source: Material) => {
            const material = source.clone() as MeshStandardMaterial;
            material.color.multiply(tint);
            this.releases.push(() => material.dispose());
            return material;
          };
          mesh.material = Array.isArray(instance.material)
            ? instance.material.map(tinted)
            : tinted(instance.material);
        }
        instance.getMatrixAt(i, matrix);
        mesh.matrix.copy(instance.matrix).multiply(matrix);
        mesh.matrixAutoUpdate = false;
        mesh.visible = instance.visible;
        instance.parent?.add(mesh);
        this.releases.push(() => mesh.removeFromParent());
      }
      instance.visible = false;
    }
    this.root.updateMatrixWorld(true);
  }
  private addMirrors() {
    const targets: Object3D[] = [];
    this.root.traverse((o) => {
      if (o.userData.atelierMirror?.enabled) targets.push(o);
    });
    for (const target of targets) {
      const setting = target.userData.atelierMirror as NonNullable<
        SceneNode["mirror"]
      >;
      const clone = target.clone(true);
      clone.matrix.identity();
      clone.matrixAutoUpdate = false;
      clone.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(clone);
      if (bounds.isEmpty()) continue;
      const size = bounds.getSize(new Vector3()),
        center = bounds.getCenter(new Vector3());
      const axis =
        setting.axis === "auto"
          ? size.x <= size.y && size.x <= size.z
            ? "x"
            : size.y <= size.z
              ? "y"
              : "z"
          : setting.axis;
      const geometry = new PlaneGeometry(
        axis === "x" ? size.z : size.x,
        axis === "y" ? size.z : size.y,
      );
      const material = new MeshPhysicalMaterial({
        color: "#ffffff",
        metalness: 1,
        roughness: 0.015,
      });
      const mirror = new Mesh(geometry, material);
      const normal = new Vector3(
        axis === "x" ? 1 : 0,
        axis === "y" ? 1 : 0,
        axis === "z" ? 1 : 0,
      ).multiplyScalar(setting.reverse ? -1 : 1);
      mirror.position
        .copy(center)
        .addScaledVector(normal, size[axis] / 2 + 0.0015);
      mirror.quaternion.copy(
        new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal),
      );
      target.add(mirror);
      this.releases.push(() => {
        mirror.removeFromParent();
        geometry.dispose();
        material.dispose();
      });
    }
  }
  async prepare(signal: AbortSignal, progress: (p: PhotoProgress) => void) {
    this.check();
    signal.throwIfAborted();
    if (this.prepared) return;
    if (this.preparing) throw Error(uiText("Espera a que termine el cálculo."));
    this.preparing = true;
    try {
      await this.prepareScene(signal, progress);
    } finally {
      this.preparing = false;
    }
  }
  private async prepareScene(
    signal: AbortSignal,
    progress: (p: PhotoProgress) => void,
  ) {
    await tick();
    this.check();
    signal.throwIfAborted();
    this.preparationRuns++;
    let cancel: () => void = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const merged = await Promise.race([
        this.tracer.setSceneAsync(this.scene, this.camera, {
          onProgress: (fraction) => {
            if (!signal.aborted)
              progress({
                stage: "prepare",
                samples: 0,
                seconds: (performance.now() - this.started) / 1000,
                fraction,
              });
          },
        }),
        new Promise<never>((_, reject) => {
          cancel = () => {
            this.releaseWorker();
            reject(new DOMException("Preparación cancelada", "AbortError"));
          };
          signal.addEventListener("abort", cancel, { once: true });
          timer = setTimeout(() => {
            this.releaseWorker();
            reject(Error(uiText("No se pudo preparar la geometría a tiempo.")));
          }, 120000);
        }),
      ]);
      this.releaseWorker();
      const guide =
        this.options.guiding === "radiance-cache"
          ? await buildRadianceGuide(
              merged as unknown as GuideScene,
              this.scene,
              this.root,
              signal,
            )
          : undefined;
      if (guide) {
        this.releases.push(() => guide.texture.dispose());
        Object.assign(this.guidingStats, guide.stats);
      }
      if (guide?.stats.active || this.options.seed !== undefined)
        configurePhotoSampling(
          this.tracer,
          guide?.stats.active ? guide : undefined,
          this.options.seed,
        );
    } finally {
      signal.removeEventListener("abort", cancel);
      clearTimeout(timer);
    }
    this.check();
    this.prepared = true;
    this.releaseWorker();
  }
  get samples() {
    return this.tracer.samples;
  }
  /** Keep the scene BVH and texture atlas. Accumulation belongs to the old pixel grid. */
  setResolution(width: number, height: number) {
    this.check();
    validateSize(width, height);
    if (!this.prepared || this.rendering)
      throw Error(uiText("Espera a que termine el cálculo."));
    if (
      width > this.renderer.capabilities.maxTextureSize ||
      height > this.renderer.capabilities.maxTextureSize
    )
      throw Error(
        uiText(
          "La GPU no admite esta captura progresiva. Puedes usar Exportar PNG.",
        ),
      );
    if (width === this.options.width && height === this.options.height) return;
    const aspect = width / height;
    if (this.camera instanceof PerspectiveCamera) this.camera.aspect = aspect;
    else {
      const halfHeight = (this.camera.top - this.camera.bottom) / 2;
      this.camera.left = -halfHeight * aspect;
      this.camera.right = halfHeight * aspect;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.tracer.tiles.set(Math.ceil(width / 192), Math.ceil(height / 192));
    this.tracer.updateCamera();
    this.options.width = width;
    this.options.height = height;
  }
  async refine(
    seconds: number,
    signal: AbortSignal,
    progress: (p: PhotoProgress) => void,
  ) {
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 600)
      throw Error(uiText("Duración de captura inválida."));
    await this.runRefinement({ seconds }, signal, progress);
  }
  async refineSamples(
    count: number,
    signal: AbortSignal,
    progress: (p: PhotoProgress) => void = () => {},
  ) {
    if (!Number.isInteger(count) || count < 1 || count > 32768)
      throw RangeError("count");
    // Completing a partially drawn image counts as the first full sample.
    await this.runRefinement(
      { samples: Math.floor(this.samples) + count },
      signal,
      progress,
    );
  }
  private async runRefinement(
    limit: { seconds: number } | { samples: number },
    signal: AbortSignal,
    progress: (p: PhotoProgress) => void,
  ) {
    if (this.rendering) throw Error(uiText("Espera a que termine el cálculo."));
    this.rendering = true;
    try {
      await this.accumulate(limit, signal, progress);
    } finally {
      this.rendering = false;
    }
  }
  private async accumulate(
    limit: { seconds: number } | { samples: number },
    signal: AbortSignal,
    progress: (p: PhotoProgress) => void,
  ) {
    this.check();
    if (!this.prepared)
      throw Error(uiText("Prepara la escena antes de acumular muestras."));
    const start = performance.now(),
      initial = this.samples;
    let renderingStarted = 0,
      notified = 0;
    do {
      this.check();
      if (signal.aborted) return;
      const previousSamples = this.samples;
      this.tracer.renderSample();
      // renderSample submits work; it does not wait for it. Without a fence
      // the CPU can queue hundreds of expensive tiles and reset the driver,
      // losing both the photo and the editor's WebGL contexts.
      // Shader compilation can take longer than a tile on a software GPU.
      // renderSample also runs while compiling, without submitting a sample;
      // leave that work under the preparation deadline, not the tile deadline.
      if (this.samples > previousSamples)
        await this.drainGpu(signal, start + this.firstTileBudgetMs);
      if (!renderingStarted && this.samples > initial)
        renderingStarted = performance.now();
      const elapsed = renderingStarted
        ? (performance.now() - renderingStarted) / 1000
        : 0;
      const fraction =
        "samples" in limit
          ? (this.samples - initial) / (limit.samples - initial)
          : elapsed / limit.seconds;
      if (performance.now() - notified > 100 || fraction >= 1) {
        notified = performance.now();
        progress({
          stage: renderingStarted ? "render" : "prepare",
          samples: this.samples,
          seconds: (performance.now() - start) / 1000,
          fraction: renderingStarted ? Math.min(1, fraction) : 0,
        });
      }
      if (
        fraction >= 1 &&
        ("samples" in limit || this.samples >= Math.max(1, initial + 1))
      )
        return;
      if (
        !renderingStarted &&
        performance.now() - start > this.firstTileBudgetMs
      )
        throw Error(
          uiText(
            "La GPU no pudo preparar la captura a tiempo. Reduce la calidad o usa PNG.",
          ),
        );
      await tick();
    } while (true);
  }
  /** Scene-linear RGBA, row zero at the bottom, before exposure, display or denoising. */
  readLinearRadiance() {
    this.check();
    if (this.samples < 1 || this.rendering)
      throw Error(
        uiText("Espera al menos una muestra completa antes de guardar."),
      );
    const target = this.tracer.target;
    const { width, height } = target;
    const data = new Float32Array(width * height * 4);
    this.renderer.readRenderTargetPixels(target, 0, 0, width, height, data);
    return { width, height, data };
  }
  async png() {
    this.check();
    if (this.samples < 1)
      throw Error(
        uiText("Espera al menos una muestra completa antes de guardar."),
      );
    const blob = await new Promise<Blob>((resolve, reject) =>
      this.renderer.domElement.toBlob(
        (b) =>
          b ? resolve(b) : reject(Error(uiText("No se pudo guardar la foto"))),
        "image/png",
      ),
    );
    return new Uint8Array(await blob.arrayBuffer());
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.releaseWorker();
    this.tracer?.dispose();
    this.environment?.dispose();
    this.releases.forEach((fn) => fn());
    this.scene.remove(this.root);
    this.renderer.domElement.removeEventListener(
      "webglcontextlost",
      this.onLost,
    );
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
