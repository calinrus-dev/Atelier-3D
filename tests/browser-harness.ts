import {
  AssetCache,
  loadGLB,
  importNodes,
  sha256,
  buildScene,
  exportGLB,
  extractWorld,
  disposeSource,
} from "../packages/scene-core";
import { newProject } from "../packages/document";
import {
  FilmRenderer,
  compileFilm,
  sampleFilm,
} from "../packages/viewer-runtime/cinema";
import { makeShot, shotPresets } from "../packages/document/film";
import {
  ImageRenderer,
  fitCamera,
  orbitCamera,
} from "../packages/viewer-runtime/render";
import { publication } from "../packages/export-core";
import { base64 } from "../apps/desktop/src/backend";
import { packGLTF } from "../packages/scene-core/gltf";
import { makeTemplate, roomTemplates } from "../apps/desktop/src/templates";
import { readAsset } from "../apps/desktop/src/backend";
import { surfacePresets, applySurface } from "../packages/scene-core/surfaces";
import {
  Group,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  Vector3,
  PerspectiveCamera,
  Box3,
} from "three";
import { apartmentFixture } from "./apartment-fixture";
import { validateProject } from "../packages/document";
import { inspectGLB } from "../packages/scene-core";
export { Box3, Vector3 } from "three";
import { walkStep } from "../packages/viewer-runtime/walking";
async function setup() {
  const buffer = await (await fetch("/demo/salon.glb")).arrayBuffer();
  const hash = await sha256(buffer);
  const loaded = await loadGLB(buffer);
  const doc = newProject("Salón Serena");
  doc.nodes = importNodes(loaded.root, hash);
  doc.resources[hash] = { name: "salon.glb", bytes: buffer.byteLength };
  const cache = new AssetCache(async () => buffer);
  const built = await buildScene(doc, cache);
  doc.camera = fitCamera(built.group);
  return { doc, cache, built, buffer };
}
Object.assign(window, {
  qa: {
    apartmentFixture,
    validateProject,
    inspectGLB,
    walkStep,
    setup,
    FilmRenderer,
    compileFilm,
    sampleFilm,
    makeShot,
    shotPresets,
    makeTemplate,
    roomTemplates,
    readAsset,
    surfacePresets,
    applySurface,
    disposeSource,
    buildScene,
    AssetCache,
    PerspectiveCamera,
    Box3,
    ImageRenderer,
    orbitCamera,
    publication,
    base64,
    exportGLB,
    extractWorld,
    loadGLB,
    importNodes,
    newProject,
    fitCamera,
    packGLTF,
    Group,
    Mesh,
    BoxGeometry,
    MeshStandardMaterial,
    Vector3,
  },
});
