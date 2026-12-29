import { t as uiText } from "../../../../packages/i18n";
import { useCallback, useEffect, useRef } from "react";
import {
  recent,
  listLibrary,
  saveProject,
  saveThumbnail,
  base64,
  readProject,
} from "../backend";
import {
  type CameraState,
  type Project,
  validateProject,
  newProject,
} from "../../../../packages/document";
import { buildScene } from "../../../../packages/scene-core";
import { ImageRenderer } from "../../../../packages/viewer-runtime/render";
import { useEditor } from "../store";
import { contentChanged } from "../autosave-policy";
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

/** The live camera plus the stored fields that this build does not know. The
 * live one goes first as well, to keep the key order of a parsed camera. */
function cameraToSave(stored: CameraState, live = stored): CameraState {
  const { projection: _projection, verticalSpan: _span, ...fields } = stored;
  return { ...live, ...fields, ...live };
}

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
  /** Project whose last thumbnail failed, so the next save tries it again. */
  const staleThumbnail = useRef<string | null>(null);
  const persist = useCallback(
    async (automatic: boolean) => {
      const d = useEditor.getState().document;
      if (!d) return;
      const frozen = validateProject({
        ...d,
        camera: cameraToSave(d.camera, cameraRef.current),
        modified: new Date().toISOString(),
      });
      return saveQueue.current.enqueue(async () => {
        const renderThumbnail =
          !automatic ||
          staleThumbnail.current === d.id ||
          contentChanged(useEditor.getState().saved, d);
        // Until the write settles the disk may hold either version, so nothing
        // counts as saved: leaving after an undo has to save again.
        if (useEditor.getState().document?.id === d.id)
          useEditor.setState({ saved: null });
        await saveProject(frozen);
        if (renderThumbnail) {
          try {
            const thumbnail = await renderImage(frozen, 480, 300);
            await saveThumbnail(
              frozen.id,
              `data:image/png;base64,${base64(thumbnail)}`,
            );
            staleThumbnail.current = null;
          } catch {
            staleThumbnail.current = d.id;
          }
        }
        const open = useEditor.getState().document;
        // Replacing the document moves the viewport to the saved camera, so
        // an autosave leaves it in place: the user may be moving again.
        if (!automatic && open === d) useEditor.setState({ document: frozen });
        // Record the write even if the document changed meanwhile: an undo may
        // have restored the previously saved one, which would look clean.
        if (open?.id === d.id)
          useEditor.getState().markSaved(automatic ? d : frozen);
        if (
          JSON.stringify(cameraToSave(d.camera, cameraRef.current)) ===
          JSON.stringify(frozen.camera)
        )
          setCameraDirty(false);
        await refresh();
        setNotice(
          staleThumbnail.current === d.id
            ? uiText("Proyecto guardado. No se pudo actualizar la miniatura.")
            : uiText("Proyecto guardado en disco."),
        );
      });
    },
    [refresh, renderImage],
  );
  const save = useCallback(() => persist(false), [persist]);
  const autosave = useCallback(() => persist(true), [persist]);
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
  return { refresh, renderImage, save, autosave, openDoc, makeNew };
}
export type ProjectCommands = ReturnType<typeof useProjectCommands>;
