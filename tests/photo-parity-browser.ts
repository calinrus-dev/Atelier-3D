import {
  Box3,
  Color,
  DirectionalLight,
  InstancedMesh,
  LinearToneMapping,
  Mesh,
  Raycaster,
  Texture,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import {
  defaultRoom,
  newProject,
  type CameraState,
  type Project,
} from "../packages/document";
import {
  environments,
  type Environment,
} from "../packages/document/environment";
import { AssetCache, buildScene } from "../packages/scene-core";
import { exteriorContextRig } from "../packages/scene-core/exterior-context";
import { sunDirection } from "../packages/scene-core/sunlight";
import { PhotoRenderer } from "../packages/viewer-runtime/photo";
import { ImageRenderer } from "../packages/viewer-runtime/render";
import { readAsset } from "../apps/desktop/src/backend";
import { roomNodes } from "../apps/desktop/src/templates";

const camera: CameraState = {
  position: [0, 1.5, 1.7],
  target: [0, 1.6, -2],
  fov: 60,
};
// The window faces north (-Z), so the evening sun stands in the middle of it.
const moods: Record<string, Environment> = {
  day: { ...environments.day, sky: true, exteriorContext: "garden" },
  evening: {
    ...environments.evening,
    sunAzimuth: -176,
    sky: true,
    exteriorContext: "garden",
  },
};

async function windowRoom(lighting: Project["lighting"], glass: boolean) {
  const room = await roomNodes({
    ...defaultRoom,
    openings: [
      {
        id: "window",
        kind: "window",
        wall: "north",
        width: 3,
        height: 1.9,
        offset: 1,
        sill: 0.5,
        frame: true,
        glass,
      },
    ],
  });
  const doc = newProject("Parity");
  doc.nodes = room.nodes;
  doc.resources = room.resources;
  doc.lighting = lighting;
  const cache = new AssetCache(readAsset);
  const built = await buildScene(doc, cache);
  return {
    root: built.group,
    async dispose() {
      built.dispose();
      await cache.dispose();
    },
  };
}

async function decode(png: Uint8Array) {
  const image = await createImageBitmap(new Blob([new Uint8Array(png)]));
  const { width, height } = image;
  const context = new OffscreenCanvas(width, height).getContext("2d")!;
  context.drawImage(image, 0, 0);
  image.close();
  let binary = "";
  for (const byte of png) binary += String.fromCharCode(byte);
  return {
    png: btoa(binary),
    data: context.getImageData(0, 0, width, height).data,
  };
}

/** What each pixel shows, away from the edges between two surfaces. */
function classify(
  root: Object3D,
  environment: Environment,
  view: PerspectiveCamera,
  width: number,
  height: number,
) {
  const exterior = exteriorContextRig(root, environment);
  exterior?.group.updateMatrixWorld(true);
  const ray = new Raycaster();
  const sun = sunDirection(environment);
  const labels: string[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      ray.setFromCamera(
        new Vector2(((x + 0.5) / width) * 2 - 1, 1 - ((y + 0.5) / height) * 2),
        view,
      );
      const solid = ray
        .intersectObject(root, true)
        .some(
          ({ object }) =>
            !((object as Mesh).material as { transmission?: number })
              .transmission,
        );
      const seen = exterior && ray.intersectObject(exterior.group, true)[0];
      if (solid) labels.push("room");
      else if (!seen) labels.push("sky");
      else if (seen.object instanceof InstancedMesh) labels.push("trees");
      else {
        ray.set(seen.point.addScaledVector(sun, 0.01), sun);
        const shaded = ray.intersectObjects([root, exterior.group], true)[0];
        labels.push(shaded ? "shade" : "ground");
      }
    }
  exterior?.dispose();
  return labels.map((label, i) =>
    [i - 1, i + 1, i - width, i + width].every((j) => labels[j] === label)
      ? label
      : "edge",
  );
}

/** Mean linear RGB of each kind of pixel, before exposure and the scene gain. */
function summarize(
  labels: string[],
  radiance: (pixel: number, target: Color) => void,
) {
  const color = new Color();
  const means: Record<
    string,
    { pixels: number; rgb: number[]; luminance: number }
  > = {};
  labels.forEach((label, i) => {
    radiance(i, color);
    const exterior = label !== "room" && label !== "edge";
    for (const name of exterior ? [label, "exterior"] : [label]) {
      const mean = (means[name] ??= {
        pixels: 0,
        rgb: [0, 0, 0],
        luminance: 0,
      });
      mean.pixels++;
      color.toArray().forEach((v, c) => (mean.rgb[c] += v));
    }
  });
  for (const mean of Object.values(means)) {
    mean.rgb = mean.rgb.map((v) => v / mean.pixels);
    const [r, g, b] = mean.rgb;
    mean.luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return means;
}

/**
 * Both renderers on the same view through a window. The means are linear because the
 * display curve darkens the average of a noisy photo.
 */
export async function compare(
  mood: string,
  { width = 192, height = 120, samples = 48, glass = false } = {},
) {
  const environment = moods[mood];
  const lighting = {
    background: "auto",
    exposure: 0.9,
    cutaway: false,
    environment,
  };
  const gain = 20;
  // Largest radiance the 8 bit capture can hold; the solar disc is cut in both.
  const limit = 4;
  const { root, dispose } = await windowRoom(lighting, glass);
  try {
    const view = new ImageRenderer(root, width, height, false, lighting);
    let viewport, linear, labels, sun;
    try {
      await view.warm(camera);
      viewport = await decode(await view.png(camera));
      view.renderer.toneMapping = LinearToneMapping;
      view.renderer.toneMappingExposure = 1 / (limit * gain);
      linear = (await decode(await view.png(camera))).data;
      const eye = view.camera as PerspectiveCamera;
      labels = classify(root, environment, eye, width, height);
      const at = sunDirection(environment)
        .multiplyScalar(100)
        .add(new Vector3(...camera.position))
        .project(eye);
      sun = [
        Math.floor(((at.x + 1) / 2) * width),
        Math.floor(((1 - at.y) / 2) * height),
      ];
    } finally {
      view.dispose();
    }
    const renderer = new PhotoRenderer(
      root,
      camera,
      { width, height, bounces: 4, textureSize: 256, seed: 7 },
      lighting,
    );
    let photo, traced: Float32Array;
    try {
      const { signal } = new AbortController();
      await renderer.prepare(signal, () => {});
      await renderer.refineSamples(samples, signal);
      photo = await decode(await renderer.png());
      traced = renderer.readLinearRadiance().data;
    } finally {
      renderer.dispose();
    }
    const pixel = (data: Uint8ClampedArray) =>
      Array.from(data.slice((sun[1] * width + sun[0]) * 4).slice(0, 3));
    return {
      viewport: {
        png: viewport.png,
        sun: pixel(viewport.data),
        means: summarize(labels, (i, color) => {
          color.fromArray(linear, i * 4).multiplyScalar(1 / 255);
          color.convertSRGBToLinear().multiplyScalar(limit);
        }),
      },
      photo: {
        png: photo.png,
        sun: pixel(photo.data),
        means: summarize(labels, (i, color) => {
          // The radiance starts at the bottom row.
          const row = height - 1 - Math.floor(i / width);
          color.fromArray(traced, (row * width + (i % width)) * 4);
          const cut = (v: number) => Math.min(v / gain, limit);
          color.setRGB(cut(color.r), cut(color.g), cut(color.b));
        }),
      },
    };
  } finally {
    await dispose();
  }
}

/** Disposal events of everything the photo adds next to the project scene. */
export async function resources(kind: "garden" | "urban") {
  const lighting = {
    background: "auto",
    exposure: 0.9,
    environment: { ...moods.day, exteriorContext: kind },
  };
  const size = { width: 64, height: 64, bounces: 2, textureSize: 64 };
  const { root, dispose } = await windowRoom(lighting, false);
  try {
    const photo = new PhotoRenderer(root, camera, size, lighting);
    const owned = new Set<
      Texture | Material | Mesh["geometry"] | InstancedMesh
    >();
    let meshes = 0;
    let instanced = 0;
    for (const child of photo.scene.children)
      if (child !== root && !(child instanceof DirectionalLight))
        child.traverse((o) => {
          if (!(o instanceof Mesh)) return;
          if (o instanceof InstancedMesh) {
            instanced += o.count;
            owned.add(o);
          } else meshes++;
          owned.add(o.geometry).add(o.material);
          if (o.material.map) owned.add(o.material.map);
        });
    if (photo.scene.background instanceof Texture)
      owned.add(photo.scene.background);
    if (photo.scene.environment) owned.add(photo.scene.environment);
    let released = 0;
    for (const resource of owned)
      (resource as Texture).addEventListener("dispose", () => released++);
    photo.dispose();
    const cut = new PhotoRenderer(root, camera, size, {
      ...lighting,
      section: { enabled: true, axis: "z", position: 0, flip: false },
    });
    // The rig surrounds the room; the section keeps what lies behind its plane.
    const bounds = new Box3();
    for (const child of cut.scene.children)
      if (child.name === "ExteriorContext")
        child.traverseVisible((o) => {
          if (o instanceof Mesh && o.geometry.attributes.position.count)
            bounds.expandByObject(o, true);
        });
    cut.dispose();
    return {
      cutDepth: [bounds.min.z, bounds.max.z],
      meshes,
      instanced,
      owned: owned.size,
      released,
      left: photo.scene.children.filter((o) => !(o instanceof DirectionalLight))
        .length,
    };
  } finally {
    await dispose();
  }
}
