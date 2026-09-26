import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Viewport, type ViewMode } from "../packages/viewer-runtime/Viewport";
import {
  AssetCache,
  loadGLB,
  sha256,
  importNodes,
  buildScene,
  disposeSource,
} from "../packages/scene-core";
import { newProject, type CameraState } from "../packages/document";
import { defaultNavigation } from "../packages/viewer-runtime/interaction";
import { fitCamera } from "../packages/viewer-runtime/render";
import "../packages/ui/studio.css";
export async function showNavigation(buffer: ArrayBuffer) {
  const hash = await sha256(buffer),
    loaded = await loadGLB(buffer),
    doc = newProject("Navigation QA"),
    cache = new AssetCache(async () => buffer);
  doc.nodes = importNodes(loaded.root, hash);
  doc.resources[hash] = { name: "scene.glb", bytes: buffer.byteLength };
  doc.nodes[0].walkable = true;
  doc.nodes[0].collisionMode = "surface";
  disposeSource(loaded.root);
  const built = await buildScene(doc, cache);
  doc.camera = fitCamera(built.group);
  built.dispose();
  let pose: CameraState = doc.camera,
    menus = 0;
  const host = document.createElement("div");
  Object.assign(host.style, {
    width: "1100px",
    height: "680px",
    position: "fixed",
    inset: "0",
  });
  document.body.append(host);
  const root = createRoot(host);
  function View() {
    const [mode, setMode] = useState<ViewMode>("scene");
    return (
      <Viewport
        document={doc}
        cache={cache}
        viewMode={mode}
        onViewMode={setMode}
        navigationSettings={defaultNavigation}
        onCamera={(c) => {
          pose = c;
        }}
        onContext={() => menus++}
      />
    );
  }
  root.render(<View />);
  return {
    getPose: () => pose,
    getMenus: () => menus,
    close: () => {
      root.unmount();
      host.remove();
      void cache.dispose();
    },
  };
}
