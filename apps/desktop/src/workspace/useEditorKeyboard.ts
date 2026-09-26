import { t as uiText } from "../../../../packages/i18n";
import { useEffect, useEffectEvent } from "react";
import { native } from "../backend";
import { matches } from "../../../../packages/viewer-runtime/shortcuts";
import { selectionCenter } from "../../../../packages/scene-core/transform";
import { Matrix4 } from "three";
import { furnitureNudge } from "../../../../packages/viewer-runtime/keyboard";
import { useEditor } from "../store";
import type { PlacementDraft } from "./usePlacementDraft";
import type { NavigationState } from "./useNavigationState";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { WorkspaceVideo } from "./useWorkspaceVideo";
import type { Feedback } from "./useFeedback";
import type { EditorSession } from "./useEditorSession";
import type { ProjectCommands } from "./useProjectCommands";
import type { ExportSettings } from "./useExportSettings";
import type { Selection } from "./useSelection";
import type { Transforms } from "./useTransforms";
import type { RoomDraft } from "./useRoomDraft";
import type { ObjectCommands } from "./useObjectCommands";

type Input = Pick<PlacementDraft, "pending" | "setPending"> &
  Pick<
    NavigationState,
    | "drawWall"
    | "setDrawWall"
    | "shortcuts"
    | "viewMode"
    | "compare"
    | "setViewMode"
  > &
  Pick<
    WorkspaceLayout,
    "dialog" | "setDialog" | "contextMenu" | "setFocus" | "setDrawer"
  > &
  Pick<WorkspaceVideo, "videoActive"> &
  Pick<Feedback, "setNotice" | "busy" | "run"> &
  Pick<
    EditorSession,
    "doc" | "interacting" | "page" | "cameraRef" | "state" | "navigationRef"
  > &
  Pick<ProjectCommands, "save"> &
  Pick<ExportSettings, "presentation" | "preview"> &
  Pick<Selection, "selected" | "selectionLocked" | "selectedObjects"> &
  Pick<Transforms, "transformTogether"> &
  Pick<RoomDraft, "setRenaming"> &
  Pick<ObjectCommands, "duplicate" | "removeSelection">;

export function useEditorKeyboard(props: Input) {
  const {
    pending,
    setPending,
    drawWall,
    setDrawWall,
    shortcuts,
    viewMode,
    compare,
    setViewMode,
    dialog,
    setDialog,
    contextMenu,
    setFocus,
    setDrawer,
    videoActive,
    setNotice,
    busy,
    run,
    doc,
    interacting,
    page,
    cameraRef,
    state,
    navigationRef,
    save,
    presentation,
    preview,
    selected,
    selectionLocked,
    selectedObjects,
    transformTogether,
    setRenaming,
    duplicate,
    removeSelection,
  } = props;
  // One subscription, always using the current selection, modes and commands.
  const handleKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const key = e.key.toLowerCase();
    // Escape always cancels an active insertion, including while focus is
    // being restored from the catalog dialog to an inspector field.
    if (key === "escape" && (pending || drawWall) && !dialog && !videoActive) {
      e.preventDefault();
      setPending(null);
      setDrawWall(false);
      setNotice(uiText("Colocación cancelada."));
      return;
    }
    if (
      native &&
      (e.ctrlKey || e.metaKey) &&
      ["+", "=", "-", "0"].includes(key)
    )
      e.preventDefault();
    if (matches(e, "save", shortcuts)) {
      e.preventDefault();
      if (doc && !busy && !videoActive && !interacting)
        void run("Guardando…", save);
      return;
    }
    if (
      matches(e, "help", shortcuts) &&
      !dialog &&
      !(e.target instanceof HTMLInputElement) &&
      !(e.target instanceof HTMLTextAreaElement)
    ) {
      e.preventDefault();
      setDialog("shortcuts");
      return;
    }
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable) ||
      (e.target instanceof HTMLElement &&
        !!e.target.closest(
          ".library-drawer, .context-menu, .command-popover",
        )) ||
      contextMenu ||
      dialog ||
      presentation ||
      preview ||
      busy ||
      videoActive ||
      interacting ||
      page !== "editor"
    )
      return;
    if (
      viewMode !== "walk" &&
      !compare &&
      !pending &&
      selected &&
      !selectionLocked &&
      ((e.altKey &&
        [
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
          "pageup",
          "pagedown",
        ].includes(key)) ||
        ["[", "]", "{", "}"].includes(key))
    ) {
      e.preventDefault();
      const step = e.shiftKey ? 0.01 : 0.1;
      try {
        if (["[", "]", "{", "}"].includes(key)) {
          const center = selectionCenter(selectedObjects),
            angle =
              ((key === "[" || key === "{" ? -1 : 1) *
                (e.shiftKey ? 90 : 15) *
                Math.PI) /
              180;
          transformTogether(
            new Matrix4()
              .makeTranslation(...center.toArray())
              .multiply(new Matrix4().makeRotationY(angle))
              .multiply(
                new Matrix4().makeTranslation(
                  ...center.clone().negate().toArray(),
                ),
              ),
          );
        } else
          transformTogether(
            new Matrix4().makeTranslation(
              ...furnitureNudge(
                cameraRef.current ?? doc!.camera,
                key,
                step,
              ).toArray(),
            ),
          );
      } catch (error) {
        setNotice(String(error));
      }
      return;
    }
    if (key === "escape") {
      setPending(null);
      setDrawWall(false);
      if (viewMode === "walk") setViewMode("scene");
      return;
    }
    if (pending) {
      if (key === "r") {
        e.preventDefault();
        setPending((p) => (p ? { ...p, angle: (p.angle + 90) % 360 } : p));
      }
      return;
    }
    if (drawWall) return;
    if (matches(e, "walk", shortcuts)) {
      setViewMode((v) => (v === "walk" ? "scene" : "walk"));
      e.preventDefault();
      return;
    }
    if (viewMode === "walk") return;
    if (matches(e, "rename", shortcuts) && selected && !compare) {
      e.preventDefault();
      setRenaming({ id: selected.id, value: selected.name });
      return;
    }
    if (
      compare &&
      (
        [
          "undo",
          "redo",
          "duplicate",
          "delete",
          "move",
          "rotate",
          "scale",
        ] as const
      ).some((id) => matches(e, id, shortcuts))
    )
      return;
    const action = (id: Parameters<typeof matches>[1]) =>
      matches(e, id, shortcuts);
    if (action("undo")) {
      e.preventDefault();
      state.undo();
    } else if (action("redo")) {
      e.preventDefault();
      state.redo();
    } else if (action("duplicate")) {
      e.preventDefault();
      duplicate();
    } else if (action("delete")) {
      e.preventDefault();
      removeSelection();
    } else if (action("focus")) {
      e.preventDefault();
      setFocus((value) => !value);
    } else if (action("frame")) {
      e.preventDefault();
      navigationRef.current?.frame?.(state.selection);
    } else if (action("library")) {
      e.preventDefault();
      setFocus(false);
      setDrawer((value) => !value);
    } else if (action("select")) {
      e.preventDefault();
      useEditor.setState({ tool: "select" });
    } else if (action("move")) {
      e.preventDefault();
      useEditor.setState({ tool: "translate" });
    } else if (action("rotate")) {
      e.preventDefault();
      useEditor.setState({ tool: "rotate" });
    } else if (action("scale")) {
      e.preventDefault();
      useEditor.setState({ tool: "scale" });
    } else if (action("help")) {
      e.preventDefault();
      setDialog("shortcuts");
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
export type EditorKeyboard = ReturnType<typeof useEditorKeyboard>;
