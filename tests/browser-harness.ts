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
import { createRoot } from "react-dom/client";
import { createElement, useState } from "react";
import { SourcePanel } from "../apps/desktop/src/SourcePanel";
import { bindSource } from "../packages/document/sources";
import { ensureLevels } from "../packages/document/levels";
import { ScenarioCompare } from "../packages/viewer-runtime/ScenarioCompare";
import { Viewport } from "../packages/viewer-runtime/Viewport";
import { roomNodes } from "../apps/desktop/src/templates";
import { defaultRoom } from "../packages/document";
import { adjacentMatrix, connectRooms } from "../packages/scene-core/apartment";
import { configureRoom } from "../packages/scene-core/architecture";
import { captureScenario } from "../packages/document/scenarios";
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
    async anchorPreview() {
      const source = new Group(),
        piece = new Mesh(
          new BoxGeometry(1, 1, 1),
          new MeshStandardMaterial({ color: "#956749" }),
        ),
        floor = new Mesh(
          new BoxGeometry(8, 0.1, 6),
          new MeshStandardMaterial({ color: "#9ba4a0" }),
        );
      piece.name = "Pieza";
      piece.position.set(-1.5, 0.5, 0);
      floor.name = "Suelo";
      floor.position.y = -0.05;
      source.add(piece, floor);
      const bytes = await exportGLB(source),
        hash = await sha256(bytes),
        loaded = await loadGLB(bytes),
        doc = newProject("Ajuste por puntos");
      doc.nodes = importNodes(loaded.root, hash);
      doc.resources[hash] = { name: "anchor.glb", bytes: bytes.byteLength };
      doc.nodes.find((n) => n.name === "Suelo")!.surfaceRole = "floor";
      doc.camera = { position: [0, 5, 8], target: [0, 0, 0], fov: 45 };
      const id = doc.nodes.find((n) => n.name === "Pieza")!.id;
      disposeSource(loaded.root);
      disposeSource(source);
      const cache = new AssetCache(async () => bytes);
      const host = document.createElement("div");
      host.className = "editor";
      host.style.cssText = "position:fixed;inset:0;display:flex;z-index:1";
      document.body.append(host);
      function Preview() {
        const [d, set] = useState(doc),
          [active, toggle] = useState(true);
        return createElement(Viewport, {
          document: d,
          cache,
          selected: id,
          selection: [id],
          anchor: active
            ? {
                align: false,
                onDone: () => {
                  toggle(false);
                  document.body.dataset.anchorDone = "true";
                },
              }
            : undefined,
          onTransforms: (matrices) => {
            const next = structuredClone(d);
            next.nodes.find((n) => n.id === id)!.matrix = matrices[id];
            set(next);
            document.body.dataset.anchorResult = JSON.stringify(matrices[id]);
          },
        });
      }
      createRoot(host).render(createElement(Preview));
      return {
        camera: doc.camera,
        source: [-1.5, 0, 0.5],
        target: [1.5, 0, 0.5],
      };
    },
    async sourcePreview() {
      const source = new Group();
      source.name = "Modelo";
      source.userData.atelierSourceId = "fixture-root";
      const piece = new Mesh(
        new BoxGeometry(2, 1, 1),
        new MeshStandardMaterial({ color: "#b79b76" }),
      );
      piece.name = "Mueble";
      piece.userData.atelierSourceId = "fixture-piece";
      source.add(piece);
      const bytes = await exportGLB(source),
        oldHash = await sha256(bytes),
        loaded = await loadGLB(bytes),
        doc = newProject("Actualización de prueba");
      doc.nodes = importNodes(loaded.root, oldHash);
      doc.resources[oldHash] = { name: "mueble.glb", bytes: bytes.byteLength };
      bindSource(doc.nodes, "mueble.glb");
      doc.nodes.find((n) => n.name === "Mueble")!.matrix[12] = 4;
      disposeSource(loaded.root);
      piece.position.x = 2;
      const newBytes = await exportGLB(source);
      disposeSource(source);
      const { storeAsset } = await import("../apps/desktop/src/backend");
      await storeAsset(bytes);
      const cache = new AssetCache(readAsset);
      const host = document.createElement("div");
      host.style.cssText =
        "position:fixed;inset:0;z-index:1;background:var(--panel);padding:20px;overflow:auto";
      document.body.append(host);
      function Preview() {
        const [d, set] = useState(doc);
        return createElement(SourcePanel, {
          doc: d,
          node: d.nodes[0],
          cache,
          commit: (edit: (d: typeof doc) => void) => {
            const next = structuredClone(d);
            edit(next);
            validateProject(next);
            set(next);
            document.body.dataset.updated = JSON.stringify(next);
          },
        });
      }
      createRoot(host).render(createElement(Preview));
      return { newBytes: base64(newBytes) };
    },
    async stairPreview() {
      const config = { ...defaultRoom, width: 6, depth: 8 },
        a = await roomNodes(config),
        b = await roomNodes(config),
        doc = newProject("Dos plantas");
      doc.nodes = [...a.nodes, ...b.nodes];
      doc.resources = { ...a.resources, ...b.resources };
      const upper = doc.nodes.find((n) => n.id === b.rootId)!;
      upper.matrix[13] = 3;
      upper.name = "Planta superior";
      const hole = {
        id: "stairwell",
        x: -0.85,
        z: -1.7,
        width: 1.7,
        depth: 4.1,
      };
      configureRoom(doc.nodes, a.rootId, {
        ...config,
        slabOpenings: [{ ...hole, surface: "ceiling" }],
      });
      configureRoom(doc.nodes, b.rootId, {
        ...config,
        slabOpenings: [{ ...hole, id: "upper-hole", surface: "floor" }],
      });
      ensureLevels(doc);
      const source = doc.nodes.find(
        (n) => n.parentId === a.rootId && n.surfaceRole === "north",
      )!;
      const stair = {
        ...structuredClone(source),
        id: crypto.randomUUID(),
        name: "Escalera",
        surfaceRole: "stairs" as const,
        stairs: { width: 1.2, height: 3, depth: 5.4, steps: 18 },
        matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -3, 1],
      };
      doc.nodes.push(stair);
      const cache = new AssetCache(readAsset),
        built = await buildScene(doc, cache),
        start = new Vector3(0, 1.65, -3.3),
        top = walkStep(built.group, start, new Vector3(0, 0, 6), 0, 1.65),
        bottom = walkStep(
          built.group,
          top,
          new Vector3(0, 0, -6),
          top.y - 1.65,
          1.65,
        );
      doc.camera = fitCamera(built.group);
      built.dispose();
      const host = document.createElement("div");
      host.className = "editor";
      host.style.cssText = "position:fixed;inset:0;display:flex;z-index:9999";
      document.body.append(host);
      createRoot(host).render(
        createElement(Viewport, { document: doc, cache }),
      );
      return {
        top: top.toArray(),
        bottom: bottom.toArray(),
        levels: doc.levels,
      };
    },
    async navigationPreview() {
      const doc = newProject("Navegación de prueba"),
        a = await roomNodes(defaultRoom),
        b = await roomNodes(defaultRoom);
      doc.nodes = [...a.nodes, ...b.nodes];
      doc.resources = { ...a.resources, ...b.resources };
      const first = doc.nodes.find((n) => n.id === a.rootId)!,
        second = doc.nodes.find((n) => n.id === b.rootId)!;
      first.name = "Entrada";
      second.name = "Estudio";
      second.matrix = adjacentMatrix(first, second.roomConfig!, "east");
      connectRooms(doc, first.id, second.id);
      configureRoom(doc.nodes, first.id, {
        ...first.roomConfig!,
        openings: first.roomConfig!.openings!.map((o) => ({
          ...o,
          leaf: { enabled: true, angle: 0, hinge: "start", color: "#b7a27b" },
        })),
      });
      const cache = new AssetCache(readAsset),
        built = await buildScene(doc, cache);
      doc.camera = fitCamera(built.group);
      built.dispose();
      const host = document.createElement("div");
      host.className = "editor";
      host.style.cssText = "position:fixed;inset:0;display:flex;z-index:9999";
      document.body.append(host);
      const reactRoot = createRoot(host);
      reactRoot.render(
        createElement(Viewport, {
          document: doc,
          cache,
          onCamera: (c) => {
            document.body.dataset.camera = JSON.stringify(c);
          },
        }),
      );
      return {
        doc,
        roomX: second.matrix[12],
        doors: doc.nodes.filter((n) => n.doorOpening).length,
      };
    },
    async scenarioPreview() {
      const { doc, cache, built } = await setup();
      doc.snapshots.push(captureScenario(doc, "Antes"));
      for (const node of doc.nodes) node.materials["0"] = { color: "#8d4933" };
      built.dispose();
      const host = document.createElement("div");
      host.style.cssText =
        "position:fixed;inset:0;z-index:99999;background:var(--panel);padding:20px;overflow:auto";
      document.body.append(host);
      const root = createRoot(host);
      root.render(createElement(ScenarioCompare, { document: doc, cache }));
      return { snapshots: doc.snapshots.length };
    },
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
