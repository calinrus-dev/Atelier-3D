import {
  ACESFilmicToneMapping,
  BoxGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { newProject } from "../packages/document";
import { applySolarStudy } from "../packages/document/solar-study";
import { captureScenario } from "../packages/document/scenarios";
import {
  AssetCache,
  exportGLB,
  importNodes,
  sha256,
} from "../packages/scene-core";
import { publication } from "../packages/export-core";
import { PhotoRenderer } from "../packages/viewer-runtime/photo";
import { fitCamera } from "../packages/viewer-runtime/render";
import {
  sceneExposure,
  studioLighting,
} from "../packages/viewer-runtime/lighting";

function lightDirection(scene: Scene) {
  const lights: DirectionalLight[] = [];
  scene.traverse((o) => {
    if (o instanceof DirectionalLight && o.intensity > 0) lights.push(o);
  });
  return lights[0].position.clone().sub(lights[0].target.position).normalize();
}
export async function inspectSolarPhoto() {
  const root = new Group(),
    geometry = new BoxGeometry(1, 1, 1),
    material = new MeshStandardMaterial({ color: "#d5a666" });
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  const doc = newProject("Exterior");
  doc.lighting = applySolarStudy(undefined, {
    latitude: 40.41234,
    longitude: -3.72123,
    date: "2026-06-21",
    time: "09:00",
    utcOffsetMinutes: 120,
    northDegrees: 20,
    ground: true,
  });
  const raw = await exportGLB(root),
    hash = await sha256(raw);
  const cache = new AssetCache(async () => raw);
  const renderer = new WebGLRenderer();
  let photo: PhotoRenderer | undefined;
  try {
    doc.nodes = importNodes((await cache.get(hash)).root, hash);
    doc.resources[hash] = { name: "bloque.glb", bytes: raw.byteLength };
    doc.snapshots.push(captureScenario(doc, "Verano"));
    const pub = await publication(doc, cache, { scenarios: true });
    const manifest = JSON.stringify(pub.manifest);
    const scene = new Scene(),
      clear = studioLighting(
        scene,
        renderer,
        pub.manifest.scene.lighting,
        root,
      );
    scene.add(root);
    let published: Vector3;
    let darkerGroundPixels = 0;
    try {
      published = lightDirection(scene);
      renderer.setSize(128, 128, false);
      renderer.shadowMap.enabled = true;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.toneMappingExposure = sceneExposure(pub.manifest.scene.lighting);
      const top = new OrthographicCamera(-3, 3, 3, -3, 0.1, 50);
      top.position.set(0, 8, 0);
      top.up.set(0, 0, -1);
      top.lookAt(0, 0, 0);
      const pixels = () => {
        renderer.render(scene, top);
        const gl = renderer.getContext(),
          buffer = new Uint8Array(128 * 128 * 4);
        gl.readPixels(0, 0, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
        return buffer;
      };
      const shadows = pixels();
      mesh.castShadow = false;
      const unshadowed = pixels();
      mesh.castShadow = true;
      for (let y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++) {
          if (Math.abs(x - 63.5) < 12 && Math.abs(y - 63.5) < 12) continue;
          const i = (128 * y + x) * 4;
          if (unshadowed[i] - shadows[i] > 5) darkerGroundPixels++;
        }
    } finally {
      clear();
      scene.remove(root);
    }
    photo = new PhotoRenderer(
      root,
      fitCamera(root),
      { width: 128, height: 72, bounces: 3, textureSize: 128 },
      doc.lighting,
    );
    const angle = lightDirection(photo.scene).angleTo(published);
    const signal = new AbortController().signal;
    await photo.prepare(signal, () => {});
    await photo.refine(0.05, signal, () => {});
    const samplesBefore = photo.samples;
    const start = performance.now(),
      originalContext = photo.renderer.domElement;
    photo.setResolution(192, 96);
    const resizeMs = performance.now() - start,
      resetSamples = photo.samples;
    await photo.refine(0.05, signal, () => {});
    const png = await photo.png(),
      image = await createImageBitmap(
        new Blob([new Uint8Array(png)], { type: "image/png" }),
      );
    const output = [image.width, image.height];
    image.close();
    return {
      angle,
      darkerGroundPixels,
      privateLocation: /40\.41234|-3\.72123|solarStudy/.test(manifest),
      publishedGround: pub.manifest.scene.lighting?.environment?.studyGround,
      samplesBefore,
      resetSamples,
      samplesAfter: photo.samples,
      preparations: photo.preparationCount,
      sameCanvas: originalContext === photo.renderer.domElement,
      resizeMs,
      output,
    };
  } finally {
    photo?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    await cache.dispose();
    geometry.dispose();
    material.dispose();
  }
}
