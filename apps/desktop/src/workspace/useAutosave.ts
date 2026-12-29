import { t as uiText } from "../../../../packages/i18n";
import { useEffect, useRef } from "react";
import { native, invoke } from "../backend";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEditor } from "../store";
import { playSound } from "../../../../packages/ui/sound";
import {
  AUTOSAVE_PERIOD_MS,
  AutosaveScheduler,
  INPUT_IDLE_MS,
} from "../autosave-policy";
import type { WorkspaceVideo } from "./useWorkspaceVideo";
import type { Feedback } from "./useFeedback";
import type { ProjectCommands } from "./useProjectCommands";
import type { EditorSession } from "./useEditorSession";

type Input = Pick<WorkspaceVideo, "videoActive"> &
  Pick<Feedback, "setError" | "busy"> &
  Pick<ProjectCommands, "save" | "autosave"> &
  Pick<EditorSession, "cameraDirty" | "interacting">;

export function useAutosave(props: Input) {
  const { videoActive, setError, busy, save, interacting } = props;
  const latest = useRef(props);
  latest.current = props;
  const held = useRef(new Set<string>());
  const failure = useRef("");
  const scheduler = useRef(
    new AutosaveScheduler({
      conditions: () => {
        const { document, saved } = useEditor.getState();
        const now = latest.current;
        return {
          dirty: !!document && (document !== saved || now.cameraDirty),
          inputActive: now.interacting || held.current.size > 0,
          blocked: !!now.busy || now.videoActive,
        };
      },
      save: () => latest.current.autosave(),
      // Clear only the message autosave left, never one from another command.
      onSaved: () =>
        setError((shown) => (shown === failure.current ? "" : shown)),
      onError: (e) => {
        failure.current = e instanceof Error ? e.message : String(e);
        playSound("error");
        setError(failure.current);
      },
    }),
  );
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
    const id = setInterval(
      () => void scheduler.current.request(),
      AUTOSAVE_PERIOD_MS,
    );
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    void scheduler.current.resume();
  }, [busy, videoActive, interacting]);
  // Registered once, before the viewport mounts: its controls stop propagation
  // of the keys they use, so a later listener would miss them.
  useEffect(() => {
    let idle: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      clearTimeout(idle);
      idle = setTimeout(() => void scheduler.current.resume(), INPUT_IDLE_MS);
    };
    const keyDown = (e: KeyboardEvent) => {
      // Shortcuts can lose their keyup to the system.
      if (!e.ctrlKey && !e.metaKey && !e.altKey) held.current.add(e.code);
    };
    const keyUp = (e: KeyboardEvent) => {
      held.current.delete(e.code);
      settle();
    };
    const pointerDown = (e: PointerEvent) => {
      held.current.add(`pointer-${e.pointerId}`);
    };
    const pointerUp = (e: PointerEvent) => {
      held.current.delete(`pointer-${e.pointerId}`);
      settle();
    };
    const blur = () => {
      held.current.clear();
      settle();
    };
    window.addEventListener("keydown", keyDown, true);
    window.addEventListener("keyup", keyUp, true);
    window.addEventListener("pointerdown", pointerDown, true);
    window.addEventListener("pointerup", pointerUp, true);
    window.addEventListener("pointercancel", pointerUp, true);
    window.addEventListener("blur", blur);
    return () => {
      clearTimeout(idle);
      window.removeEventListener("keydown", keyDown, true);
      window.removeEventListener("keyup", keyUp, true);
      window.removeEventListener("pointerdown", pointerDown, true);
      window.removeEventListener("pointerup", pointerUp, true);
      window.removeEventListener("pointercancel", pointerUp, true);
      window.removeEventListener("blur", blur);
    };
  }, []);
}
export type Autosave = ReturnType<typeof useAutosave>;
