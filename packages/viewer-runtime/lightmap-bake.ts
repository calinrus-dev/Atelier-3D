import { t as uiText } from "../i18n";
import { getEnvironmentTexture } from "../scene-core/environment-texture";
import { environmentBakeLights } from "../scene-core/environment-sampling";
import {
  CanvasTexture,
  Color,
  DirectionalLight,
  InstancedMesh,
  FloatType,
  Group,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  NoToneMapping,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Texture,
} from "three";
import {
  LightmapBaker,
  loadXAtlasThree,
  runComposite,
  runRefinement,
} from "lightmap-baker";
import xatlasScript from "./baker-assets/xatlas.js?url";
import xatlasWasm from "./baker-assets/xatlas.wasm?url";
import type { Project } from "../document";
import { bakeRevision } from "../document/bake";
import { environments } from "../document/environment";
import { buildScene, exportGLB, type AssetCache } from "../scene-core";
import { kelvinColor } from "../scene-core/scene-lights";

export type BakeQuality = "draft" | "balanced" | "high";
export const bakeQualities = {
  draft: { resolution: 256, samples: 16, bounces: 2 },
  balanced: { resolution: 512, samples: 48, bounces: 3 },
  high: { resolution: 1024, samples: 96, bounces: 4 },
};
export type BakeProgress = { phase: string; fraction: number };
let running = false;

function encodedAtlas(renderer: WebGLRenderer, texture: Texture, size: number) {
  const target = new WebGLRenderTarget(size, size, { type: FloatType });
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = new ShaderMaterial({
    uniforms: { source: { value: texture } },
    vertexShader:
      "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:
      "uniform sampler2D source;varying vec2 vUv;void main(){gl_FragColor=texture2D(source,vUv);}",
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  scene.add(mesh);
  const pixels = new Float32Array(size * size * 4);
  try {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  } finally {
    renderer.setRenderTarget(null);
    target.dispose();
    mesh.geometry.dispose();
    material.dispose();
  }
  let range = 0;
  for (let i = 0; i < pixels.length; i++)
    if (i % 4 !== 3) {
      if (!Number.isFinite(pixels[i]))
        throw Error(
          uiText(
            "El cálculo produjo valores de luz inválidos. Reduce la intensidad y vuelve a calcular.",
          ),
        );
      range = Math.max(range, pixels[i]);
    }
  range = Math.max(0.001, range);
  if (range > 100000)
    throw Error(
      uiText(
        "La luz supera el rango de almacenamiento. Reduce las intensidades.",
      ),
    );
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const image = new ImageData(size, size);
  for (let i = 0; i < pixels.length; i++)
    image.data[i] =
      i % 4 === 3 ? 255 : Math.round((Math.max(0, pixels[i]) / range) * 255);
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  const encoded = new CanvasTexture(canvas);
  encoded.flipY = false;
  encoded.colorSpace = NoColorSpace;
  encoded.channel = 2;
  return { texture: encoded, range };
}

/** Works on an independently built scene and never unwraps the editor's shared source geometry. */
export async function bakeLighting(
  doc: Project,
  cache: AssetCache,
  quality: BakeQuality,
  signal: AbortSignal,
  progress: (p: BakeProgress) => void,
) {
  if (running)
    throw Error(uiText("Ya hay un cálculo de iluminación en curso."));
  running = true;
  const releases: (() => void)[] = [];
  const check = () => {
    if (signal.aborted)
      throw new DOMException("Cálculo cancelado", "AbortError");
  };
  try {
    progress({ phase: "Preparar escena", fraction: 0 });
    check();
    const revision = await bakeRevision(doc),
      settings = bakeQualities[quality];
    const built = await buildScene({ ...doc, bake: undefined }, cache);
    releases.push(built.dispose);
    check();
    const warnings = new Set<string>(),
      remove: import("three").Object3D[] = [];
    let triangles = 0,
      count = 0;
    built.group.traverse((o) => {
      let parent: import("three").Object3D | null = o;
      while (parent) {
        if (
          !parent.visible ||
          parent.userData.referenceImage ||
          parent.userData.atelierRuntime ||
          parent.userData.atelierBehavior?.enabled
        ) {
          remove.push(o);
          return;
        }
        parent = parent.parent;
      }
      if (!(o instanceof Mesh)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (
        mats.some(
          (m) =>
            !(m instanceof MeshStandardMaterial) ||
            m.transparent ||
            m.alphaTest > 0 ||
            ("transmission" in m && Number(m.transmission) > 0),
        )
      ) {
        warnings.add(
          "Vidrios, transparencias y materiales sin iluminación se omiten del cálculo difuso.",
        );
        remove.push(o);
        return;
      }
      if (o instanceof InstancedMesh) {
        warnings.add("Las instancias GPU se omiten del cálculo de mapas.");
        remove.push(o);
        return;
      }
      o.geometry = o.geometry.clone();
      releases.push(() => o.geometry.dispose());
      triangles +=
        (o.geometry.index?.count ?? o.geometry.getAttribute("position").count) /
        3;
      count++;
    });
    remove.forEach((o) => o.removeFromParent());
    if (!count)
      throw Error(
        uiText("La escena no contiene superficies estáticas para calcular."),
      );
    if (triangles > 1500000 || count > 2500)
      throw Error(
        uiText(
          "El cálculo admite hasta 1,5 millones de triángulos y 2500 superficies. Simplifica los recursos antes de calcular.",
        ),
      );
    const renderer = new WebGLRenderer({ antialias: false });
    renderer.toneMapping = NoToneMapping;
    renderer.setSize(16, 16);
    releases.push(() => {
      renderer.dispose();
      renderer.forceContextLoss();
    });
    if (!renderer.extensions.has("EXT_color_buffer_float"))
      throw Error(
        uiText("Esta GPU no admite el cálculo de iluminación indirecta."),
      );
    const scene = new Scene();
    scene.add(built.group);
    const env = doc.lighting?.environment ?? environments.studio,
      gain = doc.lighting?.environment ? 20 : 1;
    const sun = new DirectionalLight(
      kelvinColor(env.sunKelvin),
      env.sunIntensity * gain,
    );
    const az = (env.sunAzimuth * Math.PI) / 180,
      el = (env.sunElevation * Math.PI) / 180;
    sun.position.set(
      Math.sin(az) * Math.cos(el) * 15,
      Math.sin(el) * 15,
      Math.cos(az) * Math.cos(el) * 15,
    );
    sun.lookAt(0, 0, 0);
    scene.add(sun);
    const hdr = getEnvironmentTexture(built.group);
    if (hdr)
      scene.add(
        environmentBakeLights(
          hdr,
          (env.hdrIntensity ?? 1) * gain,
          ((env.hdrRotation ?? 0) * Math.PI) / 180,
        ),
      );
    scene.updateMatrixWorld(true);
    await loadXAtlasThree({ scriptUrl: xatlasScript, wasmUrl: xatlasWasm });
    check();
    // The two-argument overload is required: upstream's adapter guard also matches an options object containing renderer.
    const baker = new LightmapBaker(renderer, {
      ...settings,
      castsPerFrame: 3,
      denoise: false,
      light: { position: new Vector3(0, 10, 0), intensity: 0, enabled: true },
      gi: {
        enabled: true,
        intensity: 1,
        skyColor: new Color(env.preset === "night" ? "#344660" : "#dce4ec"),
        skyIntensity: hdr ? 0 : env.ambient * gain,
      },
      ao: false,
      timeoutProtection: {
        initialTileSize: 128,
        maxBatchMs: 150,
        maxFrameMs: 12,
        autoAdapt: true,
      },
    });
    const result = await baker.bake(scene, {
      signal,
      onProgress: (phase, fraction) =>
        progress({
          phase: {
            "uv-unwrap": "Preparar UV de luz",
            geometry: "Preparar geometría",
            bake: "Calcular rebotes",
            refine: "Refinar mapas",
          }[phase],
          fraction,
        }),
    });
    releases.push(() => result.dispose());
    check();
    const carrier = new Group();
    for (const group of result.groups) {
      check();
      progress({
        phase: "Refinar y guardar mapas",
        fraction: carrier.children.length / count,
      });
      const composite = runComposite(
        renderer,
        group.textures,
        group.internalResolution,
        {
          directIntensity: 0,
          giIntensity: 1,
          aoEnabled: false,
          aoIntensity: 1,
          aoExponent: 1,
        },
      );
      releases.push(composite.dispose);
      const refined = await runRefinement(
        renderer,
        composite.texture,
        group.textures.position,
        group.internalResolution,
        {
          dilationIterations: 5,
          denoiseEnabled: true,
          denoiseSigma: 2,
          denoiseThreshold: 0.1,
          denoiseKSigma: 1,
        },
      );
      releases.push(refined.dispose);
      check();
      const atlas = encodedAtlas(
        renderer,
        refined.texture,
        group.internalResolution,
      );
      releases.push(() => atlas.texture.dispose());
      for (const mesh of group.meshes) {
        const target = mesh.userData.atelierId;
        if (typeof target !== "string" || built.map.get(target) !== mesh)
          continue;
        const material = new MeshStandardMaterial({ map: atlas.texture });
        releases.push(() => material.dispose());
        const entry = new Mesh(mesh.geometry, material);
        entry.name = "Luz indirecta";
        entry.userData = { lightmapTarget: target, lightmapRange: atlas.range };
        carrier.add(entry);
      }
    }
    check();
    if (!carrier.children.length)
      throw Error(
        uiText("No se han generado mapas para superficies editables."),
      );
    const bytes = await exportGLB(carrier);
    check();
    return {
      bytes,
      metadata: {
        version: 1 as const,
        revision,
        created: new Date().toISOString(),
        ...settings,
        meshCount: carrier.children.length,
        seconds: result.stats.duration.total / 1000,
      },
      warnings: [...warnings],
    };
  } finally {
    for (const release of releases.reverse())
      try {
        release();
      } catch {
        /* Keep cleanup independent. */
      }
    running = false;
  }
}
