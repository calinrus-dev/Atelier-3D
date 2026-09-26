import { Group, Mesh, BoxGeometry, MeshStandardMaterial } from "three";
import {
  AssetCache,
  exportGLB,
  sha256,
  importNodes,
  buildScene,
  disposeSource,
} from "../packages/scene-core";
import { newProject } from "../packages/document";
import { packMedia, unpackMedia } from "../packages/scene-core/media-resource";
import { captureScenario } from "../packages/document/scenarios";
import { publication } from "../packages/export-core";
import { createPublicationCache } from "../packages/export-core/publication-cache";
import { wavBytes } from "../packages/viewer-runtime/audio";
import { bakeLighting } from "../packages/viewer-runtime/lightmap-bake";
import { ImageRenderer } from "../packages/viewer-runtime/render";
import { bakeRevision } from "../packages/document/bake";
export async function resourcesAcceptance() {
  const root = new Group();
  for (const [name, size, pos, color] of [
    ["Floor", [4, 0.1, 4], [0, -0.05, 0], "#b9b5ae"],
    ["Wall", [0.1, 2.5, 4], [-2, 1.25, 0], "#cc5f48"],
    ["Cube", [0.8, 0.8, 0.8], [0, 0.4, 0], "#b5c3c9"],
  ] as const) {
    const mesh = new Mesh(
      new BoxGeometry(...size),
      new MeshStandardMaterial({ color }),
    );
    mesh.name = name;
    mesh.position.fromArray(pos);
    root.add(mesh);
  }
  root.updateMatrixWorld(true);
  const bytes = await exportGLB(root),
    hash = await sha256(bytes),
    assets = new Map([[hash, bytes]]),
    cache = new AssetCache(async (h) => {
      const b = assets.get(h);
      if (!b) throw Error("Missing asset " + h);
      return b;
    });
  const doc = newProject("Fixture de recursos");
  doc.nodes = importNodes((await cache.get(hash)).root, hash);
  doc.resources[hash] = { name: "fixture.glb", bytes: bytes.byteLength };
  const add = async (bytes: ArrayBuffer, name: string) => {
    const h = await sha256(bytes);
    assets.set(h, bytes);
    doc.resources[h] = { name, bytes: bytes.byteLength };
    return h;
  };
  const header = new TextEncoder().encode(
      "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 4\n",
    ),
    hdr = new Uint8Array(header.length + 64);
  hdr.set(header);
  for (let i = header.length; i < hdr.length; i += 4)
    hdr.set([128, 128, 128, 129], i);
  const hdrHash = await add(
    packMedia(hdr.buffer, "image/vnd.radiance"),
    "fixture.hdr",
  );
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 4;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#c48248";
  context.fillRect(0, 0, 4, 4);
  context.fillStyle = "#705743";
  context.fillRect(0, 0, 2, 2);
  const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!))),
    imageHash = await add(
      packMedia(await blob.arrayBuffer(), "image/png"),
      "material.png",
    );
  const wav = wavBytes(
    new Float32Array(480).fill(0.01),
    new Float32Array(480).fill(0.01),
    48000,
  );
  const audioHash = await add(packMedia(wav, "audio/wav"), "tone.wav");
  const cube = doc.nodes.find((n) => n.name === "Cube")!;
  cube.materials = {
    "0": { maps: { color: imageHash }, tileSize: 2, rotation: 35 },
  };
  cube.audio = {
    asset: audioHash,
    enabled: true,
    loop: true,
    volume: 0.2,
    start: 0,
    offset: 0,
    distance: 4,
  };
  doc.camera = { position: [4, 3, 5], target: [0, 0.7, 0], fov: 40 };
  doc.lighting = {
    background: "auto",
    exposure: 1,
    environment: {
      preset: "studio",
      sunIntensity: 0,
      sunAzimuth: 0,
      sunElevation: 30,
      sunKelvin: 5000,
      ambient: 0.3,
      reflections: 1,
      hdrAsset: hdrHash,
      hdrIntensity: 0.7,
      hdrRotation: 30,
    },
  };
  const bake = await bakeLighting(
      doc,
      cache,
      "draft",
      new AbortController().signal,
      () => {},
    ),
    bakeHash = await add(bake.bytes, "baked.glb");
  doc.bake = { ...bake.metadata, asset: bakeHash };
  doc.snapshots = [captureScenario(doc, "Original")];
  doc.lighting.exposure = 0.65;
  doc.snapshots.push(captureScenario(doc, "Alternativa"));
  doc.lighting.exposure = 1;
  // Exposure is display-only, so the bake input revision remains valid.
  const before = JSON.stringify(doc),
    output = await publication(doc, cache, { scenarios: true }),
    published = await createPublicationCache(output),
    built = await buildScene(output.manifest.scene, published);
  let lightmaps = 0,
    textures = 0;
  built.group.traverse((o) => {
    if (o instanceof Mesh) {
      for (const material of Array.isArray(o.material)
        ? o.material
        : [o.material]) {
        if (material instanceof MeshStandardMaterial) {
          if (material.lightMap) lightmaps++;
          if (material.map) textures++;
        }
      }
    }
  });
  const loadedHdr = unpackMedia(
      await published.resolve(hdrHash),
      "image/vnd.radiance",
    ),
    loadedAudio = unpackMedia(await published.resolve(audioHash), "audio/wav");
  const renderer = new ImageRenderer(
    built.group,
    640,
    360,
    false,
    output.manifest.scene.lighting,
  );
  await renderer.warm(doc.camera);
  const png = await renderer.png(doc.camera);
  let missingRejected = false;
  try {
    await published.resolve("f".repeat(64));
  } catch {
    missingRejected = true;
  }
  const report = {
    snapshots: output.manifest.scene.snapshots.length,
    lightmaps,
    textures,
    hdrBytes: loadedHdr.byteLength,
    audioBytes: loadedAudio.byteLength,
    missingRejected,
    projectUnchanged: JSON.stringify(doc) === before,
    bakePublished: !!output.manifest.scene.bake,
    sourceRevisionMatches: doc.bake.revision === (await bakeRevision(doc)),
    publishedRevisionMatches:
      output.manifest.scene.bake?.revision ===
      (await bakeRevision(output.manifest.scene)),
    png: Array.from(new Uint8Array(png)),
  };
  renderer.dispose();
  built.dispose();
  await published.dispose();
  await cache.dispose();
  disposeSource(root);
  return report;
}
