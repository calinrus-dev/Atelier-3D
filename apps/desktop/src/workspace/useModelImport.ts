import { t as uiText } from "../../../../packages/i18n";
import { prepareSerenaDemo } from "../serena-demo";
import { useState, useRef, useEffect } from "react";
import { type SceneNode, newProject } from "../../../../packages/document";
import {
  loadGLB,
  importNodes,
  disposeSource,
  buildScene,
} from "../../../../packages/scene-core";
import {
  storeAsset,
  unbase64,
  invoke,
  native,
  saveLibrary,
  base64,
} from "../backend";
import { bindSource } from "../../../../packages/document/sources";
import type { JSONDocument } from "@gltf-transform/core";
import { packGLTF } from "../../../../packages/scene-core/gltf";
import { listen } from "@tauri-apps/api/event";
import { Matrix4 } from "three";
import { fitCamera } from "../../../../packages/viewer-runtime/render";
import { cache } from "./scene-cache";
import type { Feedback } from "./useFeedback";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { WorkspaceVideo } from "./useWorkspaceVideo";
import type { EditorSession } from "./useEditorSession";
import type { Selection } from "./useSelection";
import type { ProjectCommands } from "./useProjectCommands";

type Input = Pick<
  Feedback,
  "setBusy" | "busy" | "setNotice" | "run" | "setError"
> &
  Pick<WorkspaceLayout, "setDialog" | "dialog" | "setExpanded"> &
  Pick<WorkspaceVideo, "videoActive"> &
  Pick<EditorSession, "doc" | "state" | "setCamera" | "cameraRef" | "setPage"> &
  Pick<Selection, "activeRoom"> &
  Pick<ProjectCommands, "openDoc" | "renderImage" | "refresh" | "makeNew">;

export function useModelImport(props: Input) {
  const {
    setBusy,
    busy,
    setNotice,
    run,
    setError,
    setDialog,
    dialog,
    setExpanded,
    videoActive,
    doc,
    state,
    setCamera,
    cameraRef,
    setPage,
    activeRoom,
    openDoc,
    renderImage,
    refresh,
    makeNew,
  } = props;
  const [importMode, setImportMode] = useState("scene");
  const [importUnits, setImportUnits] = useState<
      "m" | "cm" | "mm" | "in" | "ft"
    >("m"),
    [importUp, setImportUp] = useState<"Y" | "Z">("Y");
  const [staged, setStaged] = useState<{
    name: string;
    hash: string;
    nodes: SceneNode[];
    bytes: number;
    warnings: string[];
    serena: boolean;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stage = async (name: string, buffer: ArrayBuffer, serena = false) => {
    const isIFC = /\.ifc$/i.test(name);
    if (isIFC) {
      const { convertIFC } =
        await import("../../../../packages/scene-core/ifc");
      buffer = await convertIFC(buffer, name, (n) =>
        setBusy(`Importando IFC · ${n}%`),
      );
    }
    if (buffer.byteLength > 200 * 1024 * 1024)
      throw Error(uiText("Límite: 200 MB por archivo"));
    const loaded = await loadGLB(buffer);
    try {
      const hash = await storeAsset(buffer);
      const nodes = importNodes(loaded.root, hash);
      bindSource(nodes, name);
      setImportUnits("m");
      setImportUp("Y");
      setStaged({
        serena,
        name,
        hash,
        nodes,
        bytes: buffer.byteLength,
        warnings: [
          ...loaded.warnings,
          ...(isIFC
            ? [
                "IFC importado como geometría en metros con identificadores de origen. Las relaciones BIM y los parámetros constructivos no son editables como IFC.",
              ]
            : []),
        ],
      });
      setDialog("import");
    } finally {
      disposeSource(loaded.root);
    }
  };
  type ModelImport = {
    name: string;
    data?: string;
    json?: JSONDocument["json"];
    resources?: Record<string, string>;
  };
  const stageImport = async (item: ModelImport) => {
    const bytes = item.data
      ? unbase64(item.data)
      : await packGLTF(
          item.json!,
          Object.fromEntries(
            Object.entries(item.resources ?? {}).map(([key, data]) => [
              key,
              new Uint8Array(unbase64(data)),
            ]),
          ),
        );
    await stage(item.name, bytes);
  };
  const dropImport = useRef<() => void>(() => {});
  dropImport.current = () => {
    if (busy || videoActive || dialog) {
      setNotice(
        uiText("Termina la acción actual y vuelve a soltar el archivo."),
      );
      return;
    }
    void run(uiText("Leyendo archivo…"), async () => {
      const item = await invoke<ModelImport>("consume_drop");
      await stageImport(item);
    });
  };
  useEffect(() => {
    if (!native) return;
    const listeners = [
      listen("atelier-file-drop", () => dropImport.current()),
      listen<string>("atelier-drop-error", (e) => setError(e.payload)),
    ];
    return () => {
      listeners.forEach((p) => void p.then((off) => off()));
    };
  }, []);
  const choose = async () => {
    if (native) {
      const item = await invoke<{
        name: string;
        data?: string;
        json?: JSONDocument["json"];
        resources?: Record<string, string>;
      } | null>("choose_import");
      if (item) {
        const bytes = item.data
          ? unbase64(item.data)
          : await packGLTF(
              item.json!,
              Object.fromEntries(
                Object.entries(item.resources ?? {}).map(([key, data]) => [
                  key,
                  new Uint8Array(unbase64(data)),
                ]),
              ),
            );
        await stage(item.name, bytes);
      }
    } else fileRef.current?.click();
  };
  const confirmImport = async () => {
    if (!staged) return;
    const d = doc ?? newProject();
    const imported = structuredClone(staged.nodes);
    const unitScale = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 }[
      importUnits
    ];
    for (const root of imported.filter((n) => !n.parentId)) {
      const conversion = new Matrix4().makeScale(
        unitScale,
        unitScale,
        unitScale,
      );
      if (importUp === "Z")
        conversion.premultiply(new Matrix4().makeRotationX(-Math.PI / 2));
      root.matrix = conversion
        .multiply(new Matrix4().fromArray(root.matrix))
        .toArray();
      if (root.sourceBinding) {
        root.sourceBinding.units = importUnits;
        root.sourceBinding.up = importUp;
      }
    }
    if (importMode === "scene" || importMode === "both") {
      for (const root of imported.filter((n) => !n.parentId)) {
        root.collisionMode = "surface";
        root.walkable = true;
      }
    }
    if (importMode === "furniture" && activeRoom) {
      for (const node of imported.filter((n) => !n.parentId))
        node.parentId = activeRoom.id;
      setExpanded((e) => ({ ...e, [activeRoom.id]: true }));
    }
    const next = {
      ...d,
      nodes: [...d.nodes, ...imported],
      resources: {
        ...d.resources,
        [staged.hash]: { name: staged.name, bytes: staged.bytes },
      },
    };
    if (importMode !== "library") {
      const demoScene = staged.serena && d.nodes.length === 0 && importUnits === "m" && importUp === "Y" && importMode !== "furniture";
      if (demoScene) prepareSerenaDemo(next);
      if (doc) state.commit((d) => Object.assign(d, next));
      else openDoc(next);
      let cam = next.camera;
      if (!demoScene) {
        const scene = await buildScene(next, cache);
        try { cam = fitCamera(scene.group); }
        finally { scene.dispose(); }
      }
      setCamera(cam);
      cameraRef.current = cam;
      state.commit((d) => {
        d.camera = cam;
      });
      setPage("editor");
    }
    if (importMode === "library" || importMode === "both") {
      await saveLibrary({
        id: crypto.randomUUID(),
        revision: crypto.randomUUID(),
        name: staged.name,
        scope: { kind: "all-projects" },
        nodes: imported,
        resources: {
          [staged.hash]: { name: staged.name, bytes: staged.bytes },
        },
        thumbnail: `data:image/png;base64,${base64(await renderImage({ ...next, nodes: imported }, 320, 220))}`,
        category: "Escenas",
        tags: ["Importado"],
        favorite: false,
      });
      await refresh();
    }
    setStaged(null);
    setDialog(null);
    setNotice(
      uiText(
        "Importación completada. Revisa la jerarquía para confirmar los modelos reutilizables.",
      ),
    );
  };
  const demo = async () => {
    await makeNew();
    const r = await fetch("./demo/salon.glb");
    if (!r.ok) throw Error(uiText("Falta el GLB demo"));
    setImportMode("scene");
    await stage("Salón Serena.glb", await r.arrayBuffer(), true);
  };
  return {
    importMode,
    setImportMode,
    importUnits,
    setImportUnits,
    importUp,
    setImportUp,
    staged,
    setStaged,
    fileRef,
    stage,
    choose,
    confirmImport,
    demo,
  };
}
export type ModelImport = ReturnType<typeof useModelImport>;
