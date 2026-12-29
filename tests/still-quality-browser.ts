import {
  BoxGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  SpotLight,
  WebGLRenderTarget,
} from "three";
import type { CameraState, Project } from "../packages/document";
import { environments } from "../packages/document/environment";
import { ImageRenderer } from "../packages/viewer-runtime/render";

type Vec3 = [number, number, number];
type Pixels = { width: number; height: number; data: Uint8ClampedArray };
type Tier = "live" | "video" | "still";

const lighting = (): NonNullable<Project["lighting"]> => ({
  background: "#808080",
  exposure: 0.9,
  cutaway: false,
  environment: { ...environments.studio },
});

function read(source: CanvasImageSource, width: number, height: number) {
  const context = new OffscreenCanvas(width, height).getContext("2d")!;
  context.drawImage(source, 0, 0);
  return {
    width,
    height,
    data: context.getImageData(0, 0, width, height).data,
  };
}
async function decode(png: Uint8Array): Promise<Pixels> {
  const image = await createImageBitmap(new Blob([new Uint8Array(png)]));
  const pixels = read(image, image.width, image.height);
  image.close();
  return pixels;
}
const canvasPixels = (canvas: HTMLCanvasElement) =>
  read(canvas, canvas.width, canvas.height);

function box(
  root: Object3D,
  size: Vec3,
  at: Vec3,
  color: string,
  basic = false,
) {
  const mesh = new Mesh(
    new BoxGeometry(...size),
    basic
      ? new MeshBasicMaterial({ color, toneMapped: false })
      : new MeshStandardMaterial({ color, roughness: 0.8 }),
  );
  mesh.position.set(...at);
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}
function mirror(root: Object3D, size: Vec3, at: Vec3, name: string) {
  const mesh = box(root, size, at, "#20c040");
  mesh.name = name;
  mesh.userData.atelierMirror = { enabled: true, axis: "z", reverse: false };
  return mesh;
}
function release(root: Object3D) {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    o.material.map?.dispose();
    o.material.dispose();
  });
}

/** What the outermost render call sees, on any version of the renderer. */
function watch(view: ImageRenderer) {
  const passes: {
    canvas: number[];
    shadows: number[];
    mirrors: { name: string; size: number[]; samples: number }[];
  }[] = [];
  const { renderer } = view;
  const render = renderer.render.bind(renderer);
  renderer.render = (scene, camera) => {
    if (scene === view.scene && !renderer.getRenderTarget()) {
      const pass: (typeof passes)[number] = {
        canvas: [renderer.domElement.width, renderer.domElement.height],
        shadows: [],
        mirrors: [],
      };
      scene.traverse((o) => {
        if (o instanceof PointLight || o instanceof SpotLight)
          pass.shadows.push(o.shadow.mapSize.x);
        if (o.name !== "Reflejo planar") return;
        const target = (
          o as Object3D & { getRenderTarget(): WebGLRenderTarget }
        ).getRenderTarget();
        pass.mirrors.push({
          name: o.parent!.name,
          size: [target.width, target.height],
          samples: target.samples,
        });
      });
      passes.push(pass);
    }
    render(scene, camera);
  };
  return passes;
}

/** Texel checks finer than a pixel: multisampling cannot resolve them, supersampling can. */
function checks() {
  const root = new Group();
  const texture = new DataTexture(
    new Uint8Array([
      0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255,
    ]),
    2,
    2,
  );
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(70, 40);
  texture.needsUpdate = true;
  const plane = new Mesh(
    new PlaneGeometry(4, 2.25),
    new MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  plane.rotation.set(-0.5, 0.3, 0.2);
  root.add(plane);
  const camera: CameraState = {
    position: [0, 0, 2.6],
    target: [0, 0, 0],
    fov: 38,
  };
  return { root, camera };
}

function rmse(image: Pixels, reference: Pixels) {
  const factor = reference.width / image.width;
  let total = 0;
  for (let y = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++) {
      let mean = 0;
      for (let v = 0; v < factor; v++)
        for (let u = 0; u < factor; u++)
          mean +=
            reference.data[
              ((y * factor + v) * reference.width + x * factor + u) * 4
            ];
      const error = image.data[(y * image.width + x) * 4] - mean / factor ** 2;
      total += error * error;
    }
  return Math.sqrt(total / (image.width * image.height));
}

/** Error of each tier against the same frame with 64 samples per pixel. */
export async function supersampling() {
  const { root, camera } = checks();
  const width = 320,
    height = 180;
  let reference: Pixels;
  const large = new ImageRenderer(
    root,
    width * 8,
    height * 8,
    false,
    lighting(),
  );
  try {
    reference = canvasPixels(large.draw(camera, undefined, false, "live"));
  } finally {
    large.dispose();
  }
  const view = new ImageRenderer(root, width, height, false, lighting());
  const passes = watch(view);
  try {
    const live = canvasPixels(view.draw(camera, undefined, false, "live"));
    const video = canvasPixels(view.draw(camera));
    const still = await decode(await view.png(camera));
    return {
      sizes: [live, video, still].map((p) => [p.width, p.height]),
      canvases: passes.map((p) => p.canvas),
      error: {
        live: rmse(live, reference),
        video: rmse(video, reference),
        still: rmse(still, reference),
      },
    };
  } finally {
    view.dispose();
    release(root);
  }
}

/** Four small mirrors come first in the document; the fifth fills the view. */
export async function mirrors() {
  const root = new Group();
  for (const [i, x] of [-1.7, -1.3, 1.3, 1.7].entries())
    mirror(root, [0.2, 0.2, 0.02], [x, 1.1, 0], `small-${i}`);
  mirror(root, [2, 1.6, 0.02], [0, 0, 0], "large");
  // Bright enough to survive the exposure that the reflector applies.
  const wall = box(root, [12, 12, 0.1], [0, 0, 6], "#ff0000", true);
  (wall.material as MeshBasicMaterial).color.multiplyScalar(20);
  const camera: CameraState = {
    position: [0.2, 0, 4],
    target: [0, 0, 0],
    fov: 42,
  };
  const view = new ImageRenderer(root, 1280, 720, false, lighting());
  const passes = watch(view);
  try {
    await view.warm(camera);
    passes.length = 0;
    const still = await decode(await view.png(camera));
    const center = (360 * 1280 + 640) * 4;
    view.draw(camera);
    // From behind, the large mirror shows nothing: only its front counts.
    view.draw({ position: [0.2, 0, -4], target: [0, 0, 0], fov: 42 });
    return {
      center: Array.from(still.data.slice(center, center + 3)),
      still: passes[0].mirrors,
      video: passes[1].mirrors,
      behind: passes[2].mirrors.map((m) => m.name),
    };
  } finally {
    view.dispose();
    release(root);
  }
}

function lamps(root: Object3D) {
  const spot = new SpotLight("#ffffff", 900, 12, 0.7, 0.2, 2);
  spot.position.set(0.6, 4, 0.4);
  const point = new PointLight("#ffffff", 40, 12, 2);
  point.position.set(-2, 3, 1.5);
  for (const light of [spot, point]) {
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.normalBias = 0.015;
    light.shadow.bias = -0.0001;
    light.shadow.camera.near = 0.05;
    light.shadow.camera.far = 12;
    root.add(light);
  }
  root.add(spot.target);
  return [spot, point];
}

export async function shadows() {
  const root = new Group();
  box(root, [6, 0.1, 6], [0, -0.05, 0], "#d8d4cc");
  const block = box(root, [0.7, 0.05, 0.7], [0, 1.2, 0], "#5577aa");
  // Only its shadow reaches the camera.
  Object.assign(block.material, { colorWrite: false, depthWrite: false });
  const lights = lamps(root);
  const settings = lighting();
  settings.environment!.sunIntensity = 0;
  settings.environment!.ambient = 0.05;
  const camera: CameraState = {
    position: [0, 5, 0.01],
    target: [0, 0, 0],
    fov: 45,
  };
  const view = new ImageRenderer(root, 1920, 1080, false, settings);
  const passes = watch(view);
  const sizes = () => lights.map((l) => l.shadow.mapSize.x);
  /** Width in pixels of the hardest shadow edge, averaged along it to cancel filter noise. */
  const edge = (image: Pixels) => {
    const profile = Array.from({ length: 1000 }, (_, x) => {
      let total = 0;
      for (let y = 500; y < 580; y++)
        total += image.data[(y * image.width + 460 + x) * 4];
      return total / 80;
    });
    const steps = profile.slice(2).map((v, i) => Math.abs(v - profile[i]) / 2);
    return (Math.max(...profile) - Math.min(...profile)) / Math.max(...steps);
  };
  try {
    const live = canvasPixels(view.draw(camera, undefined, false, "live"));
    const still = await decode(await view.png(camera));
    view.draw(camera);
    const during = passes.map((p) => p.shadows);
    const after = sizes();
    block.onBeforeRender = () => {
      throw Error("broken object");
    };
    let failure = "";
    try {
      await view.png(camera);
    } catch (error) {
      failure = (error as Error).message;
    }
    return {
      during,
      after,
      failure,
      afterFailure: sizes(),
      transmission: view.renderer.transmissionResolutionScale,
      edges: { live: edge(live), still: edge(still) },
    };
  } finally {
    view.dispose();
    release(root);
  }
}

/** Dimension lines are one pixel wide, so a reduced frame must not fade them. */
export async function measurements() {
  const root = new Group();
  box(root, [4, 0.1, 3], [0, -0.05, 0], "#303030");
  root.userData.measurements = [
    {
      id: "m",
      name: "",
      a: [-1.5, 0.2, 0.5],
      b: [1.5, 0.2, 0.5],
      visible: true,
    },
  ];
  const camera: CameraState = {
    position: [0, 4, 0.01],
    target: [0, 0, 0],
    fov: 45,
  };
  // With an environment, exposure darkens the lines almost to black.
  const view = new ImageRenderer(root, 640, 360, true, {
    ...lighting(),
    environment: undefined,
  });
  const strength = (image: Pixels) => {
    let total = 0;
    for (let i = 0; i < image.data.length; i += 4)
      total += Math.max(0, image.data[i] - image.data[i + 2] - 40);
    return total;
  };
  try {
    const live = canvasPixels(view.draw(camera, undefined, false, "live"));
    const still = await decode(await view.png(camera));
    return {
      live: strength(live),
      still: strength(still),
      corner: still.data[3],
      visible: view.scene.children.every((o) => o.visible),
    };
  } finally {
    view.dispose();
    release(root);
  }
}

/** A 4K export, and one where the browser grants a smaller drawing buffer than asked. */
export async function large() {
  const { root, camera } = checks();
  const run = async (width: number, height: number, granted?: number) => {
    const view = new ImageRenderer(root, width, height, false, lighting());
    const gl = view.renderer.getContext();
    if (granted)
      Object.defineProperty(gl, "drawingBufferWidth", {
        get: () => Math.min(granted, view.renderer.domElement.width),
      });
    const passes = watch(view);
    try {
      const start = performance.now();
      const image = await decode(await view.png(camera));
      return {
        size: [image.width, image.height],
        canvas: passes[0].canvas,
        lost: gl.isContextLost(),
        error: gl.getError(),
        ms: performance.now() - start,
      };
    } finally {
      view.dispose();
    }
  };
  try {
    return {
      ultra: await run(3840, 2160),
      clamped: await run(640, 360, 640),
    };
  } finally {
    release(root);
  }
}

/** A lit room with two shadow lamps, the sun, a mirror and a pane of glass. */
function room() {
  const root = new Group();
  box(root, [6, 0.1, 6], [0, -0.05, 0], "#b99d77");
  box(root, [6, 3, 0.1], [0, 1.5, -3], "#e4e1d7");
  box(root, [0.1, 3, 6], [-3, 1.5, 0], "#d7dfe4");
  for (let i = 0; i < 12; i++)
    box(
      root,
      [0.35, 0.3 + (i % 4) * 0.25, 0.35],
      [-2.2 + (i % 6) * 0.85, 0.2, -1.8 + Math.floor(i / 6) * 1.6],
      i % 2 ? "#c2452d" : "#2d6fc2",
    );
  mirror(root, [2, 1.4, 0.04], [0.6, 1.5, -2.9], "mirror");
  const pane = box(root, [1.2, 1.4, 0.03], [1.6, 0.8, 0.8], "#ffffff");
  Object.assign(pane.material, { transparent: true, opacity: 0.3 });
  lamps(root);
  const camera: CameraState = {
    position: [1.5, 1.8, 4.2],
    target: [-0.2, 0.9, -1],
    fov: 50,
  };
  return { root, camera };
}

export async function cost(width: number, height: number, frames: number) {
  const { root, camera } = room();
  const view = new ImageRenderer(root, width, height, false, lighting());
  const passes = watch(view);
  const probe = new OffscreenCanvas(1, 1).getContext("2d", {
    willReadFrequently: true,
  })!;
  const measure = (tier: Tier) => {
    const times: number[] = [];
    for (let i = 0; i <= frames; i++) {
      const start = performance.now();
      const frame = view.draw(camera, undefined, false, tier);
      probe.drawImage(frame, 0, 0);
      probe.getImageData(0, 0, 1, 1);
      // The first frame allocates the buffers of the tier.
      if (i) times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    return {
      ms: times[Math.floor(times.length / 2)],
      ...passes.at(-1)!,
      textures: view.renderer.info.memory.textures,
    };
  };
  try {
    await view.warm(camera);
    const live = measure("live"),
      video = measure("video"),
      still = measure("still");
    const again = [measure("video"), measure("still")].map((m) => m.textures);
    const debug = view.renderer
      .getContext()
      .getExtension("WEBGL_debug_renderer_info");
    const gpu = debug
      ? view.renderer.getContext().getParameter(debug.UNMASKED_RENDERER_WEBGL)
      : "unknown";
    view.dispose();
    return {
      gpu,
      live,
      video,
      still,
      again,
      leaked: view.renderer.info.memory.textures,
    };
  } finally {
    release(root);
  }
}
