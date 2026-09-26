import { t as uiText } from "../../../../packages/i18n";
import { useCallback, useEffect } from "react";
import {
  recent,
  listLibrary,
  saveProject,
  saveThumbnail,
  base64,
  readProject,
} from "../backend";
import {
  type Project,
  validateProject,
  newProject,
} from "../../../../packages/document";
import { buildScene } from "../../../../packages/scene-core";
import { ImageRenderer } from "../../../../packages/viewer-runtime/render";
import { useEditor } from "../store";
import { cache } from "./scene-cache";
import type { EditorSession } from "./useEditorSession";
import type { Catalogs } from "./useCatalogs";
import type { Feedback } from "./useFeedback";
import type { NavigationState } from "./useNavigationState";
import type { PlacementDraft } from "./usePlacementDraft";

type Input = Pick<
  EditorSession,
  | "setRecents"
  | "cameraRef"
  | "saveQueue"
  | "setCameraDirty"
  | "state"
  | "setPage"
  | "setCamera"
  | "setBuilt"
  | "doc"
> &
  Pick<Catalogs, "setLibrary"> &
  Pick<Feedback, "setError" | "setNotice"> &
  Pick<
    NavigationState,
    | "setAnchoring"
    | "setMeasuring"
    | "setCompare"
    | "setIsolated"
    | "setDrawWall"
    | "setViewMode"
  > &
  Pick<PlacementDraft, "setPending">;

export function useProjectCommands(props: Input) {
  const {
    setRecents,
    cameraRef,
    saveQueue,
    setCameraDirty,
    state,
    setPage,
    setCamera,
    setBuilt,
    doc,
    setLibrary,
    setError,
    setNotice,
    setAnchoring,
    setMeasuring,
    setCompare,
    setIsolated,
    setDrawWall,
    setViewMode,
    setPending,
  } = props;
  const refresh = useCallback(async () => {
    setRecents(await recent());
    setLibrary(await listLibrary());
  }, []);
  useEffect(() => {
    void refresh().catch((e) => setError(String(e)));
    return () => {
      void cache.dispose();
    };
  }, [refresh]);
  const renderImage = useCallback(
    async (
      document: Project,
      width = 1280,
      height = 720,
      alpha = false,
      resourceCache = cache,
    ) => {
      const scene = await buildScene(document, resourceCache);
      let renderer: ImageRenderer | undefined;
      try {
        renderer = new ImageRenderer(
          scene.group,
          width,
          height,
          alpha,
          document.lighting,
        );
        await renderer.warm(document.camera);
        return await renderer.png(document.camera);
      } finally {
        renderer?.dispose();
        scene.dispose();
      }
    },
    [],
  );
  const save = useCallback(async () => {
    const d = useEditor.getState().document;
    if (!d) return;
    const frozen = validateProject({
      ...d,
      camera: cameraRef.current ?? d.camera,
      modified: new Date().toISOString(),
    });
    return saveQueue.current.enqueue(async () => {
      await saveProject(frozen);
      let thumbnailFailed = false;
      try {
        const thumbnail = await renderImage(frozen, 480, 300);
        await saveThumbnail(
          frozen.id,
          `data:image/png;base64,${base64(thumbnail)}`,
        );
      } catch {
        thumbnailFailed = true;
      }
      if (useEditor.getState().document === d) {
        useEditor.setState({ document: frozen });
        useEditor.getState().markSaved(frozen);
      }
      if (JSON.stringify(cameraRef.current) === JSON.stringify(frozen.camera))
        setCameraDirty(false);
      await refresh();
      setNotice(
        thumbnailFailed
          ? uiText("Proyecto guardado. No se pudo actualizar la miniatura.")
          : uiText("Proyecto guardado en disco."),
      );
    });
  }, [refresh, renderImage]);
  const openDoc = (d: Project) => {
    setAnchoring(false);
    setMeasuring(false);
    state.open(d);
    setPage("editor");
    setCamera(d.camera);
    cameraRef.current = d.camera;
    setCameraDirty(false);
    setBuilt(null);
    setCompare(null);
    setIsolated(null);
    setPending(null);
    setDrawWall(false);
    setViewMode(d.camera.projection === "orthographic" ? "plan" : "scene");
  };
  const makeNew = async () => {
    if (doc && doc !== state.saved) await save();
    openDoc(newProject());
  };
  useEffect(() => {
    const id = sessionStorage.getItem("atelier-reopen");
    if (!id) return;
    sessionStorage.removeItem("atelier-reopen");
    void readProject(id)
      .then(openDoc)
      .catch((e) => setError(String(e)));
  }, []);
  return { refresh, renderImage, save, openDoc, makeNew };
}
export type ProjectCommands = ReturnType<typeof useProjectCommands>;
