import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Texture,
} from "three";
import { newProject, type Project } from "../packages/document";
import { environments } from "../packages/document/environment";
import {
  AssetCache,
  buildScene,
  disposeSource,
  exportGLB,
  importNodes,
  loadGLB,
  sha256,
} from "../packages/scene-core";
import { opticalMaterialPresets } from "../packages/scene-core/physical-material";
import { PhotoRenderer } from "../packages/viewer-runtime/photo";
import { ImageRenderer } from "../packages/viewer-runtime/render";
import { readAsset } from "../apps/desktop/src/backend";
import { prepareSerenaDemo } from "../apps/desktop/src/serena-demo";
import { makeTemplate, roomTemplates } from "../apps/desktop/src/templates";

type Vec3 = [number, number, number];
export type Mutation = "exposure" | "sky";

async function stage(
  doc: Project,
  read: (hash: string) => Promise<ArrayBuffer>,
) {
  const cache = new AssetCache(read);
  const built = await buildScene(doc, cache);
  return {
    root: built.group,
    lighting: doc.lighting!,
    camera: doc.camera,
    async dispose() {
      built.dispose();
      await cache.dispose();
    },
  };
}

async function assetProject(bytes: ArrayBuffer) {
  const hash = await sha256(bytes);
  const { root } = await loadGLB(bytes);
  const doc = newProject("Visual");
  doc.nodes = importNodes(root, hash);
  doc.resources[hash] = { name: "scene.glb", bytes: bytes.byteLength };
  disposeSource(root);
  return doc;
}

async function serena(night = false) {
  const bytes = await (await fetch("/demo/salon.glb")).arrayBuffer();
  const doc = await assetProject(bytes);
  prepareSerenaDemo(doc);
  if (night) {
    doc.lighting!.environment = {
      ...environments.night,
      sky: true,
      exteriorContext: "garden",
    };
    const lamp = { ...doc.lights![0], kind: "point" as const, kelvin: 2700 };
    doc.lights = [
      { ...lamp, id: "floor", position: [1.1, 1.75, -0.6], lumens: 500 },
      { ...lamp, id: "corner", position: [-1.9, 1.5, -1.2], lumens: 250 },
    ];
  }
  return stage(doc, async () => bytes);
}

async function template(id: string, camera?: Project["camera"]) {
  const doc = await makeTemplate(roomTemplates.find((t) => t.id === id)!);
  return stage({ ...doc, camera: camera ?? doc.camera }, readAsset);
}

/** Water, a pane and a planar mirror around solid colours, all lit by the day sky. */
async function optics() {
  const source = new Group();
  const box = (name: string, size: Vec3, at: Vec3, color = "#ffffff") => {
    const mesh = new Mesh(
      new BoxGeometry(...size),
      new MeshStandardMaterial({ color, roughness: 0.7 }),
    );
    mesh.name = name;
    mesh.position.set(...at);
    source.add(mesh);
  };
  box("floor", [4, 0.1, 3], [0, -0.05, 0], "#b99d77");
  box("wall", [4, 2, 0.1], [0, 1, -1.5], "#e4e1d7");
  box("basin", [1.7, 0.02, 1.2], [-0.8, 0.01, 0.55], "#f2f0e8");
  box("red", [0.4, 0.4, 0.4], [-0.7, 0.2, -0.6], "#c2452d");
  box("blue", [0.4, 0.9, 0.4], [1.1, 0.45, -0.8], "#2d6fc2");
  box("mirror", [1.5, 1.3, 0.04], [-0.9, 1.05, -1.42]);
  box("poolWater", [1.6, 0.2, 1.1], [-0.8, 0.13, 0.55]);
  box("architecturalGlass", [1.1, 1.3, 0.03], [1.1, 0.65, 0.1]);
  const bytes = await exportGLB(source);
  disposeSource(source);
  const doc = await assetProject(bytes);
  for (const node of doc.nodes) {
    const optical = opticalMaterialPresets[node.name];
    if (optical) node.materials["0"] = optical;
    if (node.name === "mirror")
      node.mirror = { enabled: true, axis: "z", reverse: false };
  }
  doc.camera = { position: [0.5, 1.7, 4.2], target: [0, 0.75, -0.3], fov: 42 };
  doc.lighting = {
    background: "auto",
    exposure: 0.9,
    environment: {
      ...environments.day,
      sunAzimuth: 40,
      sky: true,
      exteriorContext: "garden",
    },
  };
  return stage(doc, async () => bytes);
}

const stages: Record<string, () => ReturnType<typeof stage>> = {
  "serena-day": () => serena(),
  "window-day": () =>
    template("living-pbr", {
      position: [0.3, 1.6, 1.9],
      target: [0, 1.5, -2.2],
      fov: 60,
    }),
  "apartment-day": () => template("apartment"),
  "glass-water-mirror": optics,
  "night-lamps": () => serena(true),
  "photo-small": optics,
};

export async function decode(png: Uint8Array | string) {
  const bytes =
    typeof png === "string"
      ? Uint8Array.from(atob(png), (c) => c.charCodeAt(0))
      : new Uint8Array(png);
  const image = await createImageBitmap(new Blob([bytes]));
  const { width, height } = image;
  const context = new OffscreenCanvas(width, height).getContext("2d")!;
  context.drawImage(image, 0, 0);
  image.close();
  const { data } = context.getImageData(0, 0, width, height);
  const encode = (part: Uint8Array | Uint8ClampedArray) => {
    let text = "";
    for (let i = 0; i < part.length; i += 0x8000)
      text += String.fromCharCode(...part.subarray(i, i + 0x8000));
    return btoa(text);
  };
  return { width, height, png: encode(bytes), rgba: encode(data) };
}

/** `main` is the golden view. `zenith` looks straight up; `open` hides every pane. */
export async function capture(name: string, mutation?: Mutation) {
  const { root, lighting, camera, dispose } = await stages[name]();
  if (mutation === "exposure") lighting.exposure *= 0.9;
  try {
    if (name === "photo-small") {
      const photo = new PhotoRenderer(
        root,
        camera,
        { width: 192, height: 108, bounces: 4, textureSize: 256, seed: 7 },
        lighting,
      );
      try {
        const { signal } = new AbortController();
        await photo.prepare(signal, () => {});
        await photo.refineSamples(8, signal);
        return { main: await decode(await photo.png()) };
      } finally {
        photo.dispose();
      }
    }
    const view = new ImageRenderer(root, 384, 216, false, lighting);
    try {
      if (mutation === "sky") {
        const sky = view.scene.background as Texture;
        sky.flipY = !sky.flipY;
        sky.needsUpdate = true;
      }
      await view.warm(camera);
      const main = await decode(await view.png(camera));
      const zenith = await decode(
        await view.png({ position: [0, 9, 0], target: [0, 19, 0.1], fov: 40 }),
      );
      root.traverse((o) => {
        if (o instanceof Mesh && o.material.transmission > 0) o.visible = false;
      });
      const open = await decode(await view.png(camera));
      return { main, zenith, open };
    } finally {
      view.dispose();
    }
  } finally {
    await dispose();
  }
}
