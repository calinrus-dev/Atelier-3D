import { t as uiText } from "../../../../packages/i18n";
import { useEffect } from "react";
import { native, invoke } from "../backend";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEditor } from "../store";
import type { WorkspaceVideo } from "./useWorkspaceVideo";
import type { Feedback } from "./useFeedback";
import type { ProjectCommands } from "./useProjectCommands";
import type { EditorSession } from "./useEditorSession";

type Input = Pick<WorkspaceVideo, "videoActive"> &
  Pick<Feedback, "setError" | "busy" | "run"> &
  Pick<ProjectCommands, "save"> &
  Pick<EditorSession, "cameraDirty" | "interacting">;

export function useAutosave(props: Input) {
  const { videoActive, setError, busy, run, save, cameraDirty, interacting } =
    props;
  useEffect(() => {
    if (!native) return;
    const listener = getCurrentWindow().onCloseRequested(async (event) => {
      event.preventDefault();
      if (videoActive) {
        setError(uiText("Termina o cancela la exportación antes de cerrar."));
        return;
      }
      try {
        if (useEditor.getState().document) await save();
        await invoke("close_app");
      } catch (e) {
        setError(
          uiText("No se pudo guardar antes de cerrar: {0}", [String(e)]),
        );
      }
    });
    return () => {
      void listener.then((unlisten) => unlisten());
    };
  }, [save, videoActive]);
  useEffect(() => {
    const id = setInterval(() => {
      const s = useEditor.getState();
      if (
        s.document &&
        (s.document !== s.saved || cameraDirty) &&
        !busy &&
        !videoActive &&
        !interacting
      )
        void run("Autoguardando…", save);
    }, 45000);
    return () => clearInterval(id);
  }, [busy, videoActive, interacting, cameraDirty, run, save]);
}
export type Autosave = ReturnType<typeof useAutosave>;
