import { t as uiText } from "../../../../packages/i18n";
import { type EditorAction, useCommandAPI } from "../ActionPalette";
import { defaultRoom } from "../../../../packages/document";
import { useEffect } from "react";
import { matches } from "../../../../packages/viewer-runtime/shortcuts";
import type { Feedback } from "./useFeedback";
import type { ProjectCommands } from "./useProjectCommands";
import type { NavigationState } from "./useNavigationState";
import type { EditorSession } from "./useEditorSession";
import type { ModelImport } from "./useModelImport";
import type { RoomDraft } from "./useRoomDraft";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { PlacementDraft } from "./usePlacementDraft";
import type { Selection } from "./useSelection";
import type { ObjectCommands } from "./useObjectCommands";
import type { Film } from "./useFilm";
import type { WorkspaceVideo } from "./useWorkspaceVideo";

type Input = Pick<Feedback, "run" | "busy"> &
  Pick<ProjectCommands, "makeNew" | "save"> &
  Pick<NavigationState, "shortcuts" | "compare" | "setViewMode"> &
  Pick<EditorSession, "doc" | "state" | "navigationRef"> &
  Pick<ModelImport, "choose"> &
  Pick<RoomDraft, "setRoomEditId" | "setRoom"> &
  Pick<WorkspaceLayout, "setDialog" | "setHierarchyOpen"> &
  Pick<PlacementDraft, "setReplaceId"> &
  Pick<Selection, "selected"> &
  Pick<ObjectCommands, "duplicate"> &
  Pick<Film, "openFilm"> &
  Pick<WorkspaceVideo, "videoActive">;

export function useEditorActions(props: Input) {
  const {
    run,
    busy,
    makeNew,
    save,
    shortcuts,
    compare,
    setViewMode,
    doc,
    state,
    navigationRef,
    choose,
    setRoomEditId,
    setRoom,
    setDialog,
    setHierarchyOpen,
    setReplaceId,
    selected,
    duplicate,
    openFilm,
    videoActive,
  } = props;
  const actionList: EditorAction[] = [
    {
      id: "new",
      label: uiText("Nuevo proyecto"),
      group: "Proyecto",
      run: () => run("Creando…", makeNew),
    },
    {
      id: "save",
      label: uiText("Guardar proyecto"),
      group: "Proyecto",
      shortcut: shortcuts.save,
      disabled: !doc,
      run: () => run("Guardando…", save),
    },
    {
      id: "import",
      label: uiText("Importar modelo GLB / glTF / IFC"),
      group: "Añadir",
      disabled: !doc,
      run: () => run("Importando…", choose),
    },
    {
      id: "room",
      label: uiText("Nueva estancia"),
      group: "Añadir",
      disabled: !doc,
      run: () => {
        setRoomEditId(null);
        setRoom(defaultRoom);
        setDialog("room");
      },
    },
    {
      id: "catalog",
      label: uiText("Añadir mueble del catálogo"),
      group: "Añadir",
      disabled: !doc,
      run: () => {
        setReplaceId(null);
        setDialog("catalog");
      },
    },
    {
      id: "plan",
      label: uiText("Crear espacios desde un plano"),
      group: "Añadir",
      disabled: !doc,
      run: () => setDialog("plan-import"),
    },
    {
      id: "undo",
      label: uiText("Deshacer"),
      group: "Edición",
      shortcut: shortcuts.undo,
      disabled: !state.past.length || !!compare,
      run: state.undo,
    },
    {
      id: "redo",
      label: uiText("Rehacer"),
      group: "Edición",
      shortcut: shortcuts.redo,
      disabled: !state.future.length || !!compare,
      run: state.redo,
    },
    {
      id: "duplicate",
      label: uiText("Duplicar selección"),
      group: "Edición",
      shortcut: shortcuts.duplicate,
      disabled: !selected || !!compare,
      run: duplicate,
    },
    {
      id: "precision",
      label: uiText("Medir y seccionar"),
      group: "Vista",
      disabled: !doc,
      run: () => setDialog("precision"),
    },
    {
      id: "walk",
      label: uiText("Entrar o salir de Recorrer"),
      group: "Vista",
      shortcut: shortcuts.walk,
      disabled: !doc,
      run: () => setViewMode((v) => (v === "walk" ? "scene" : "walk")),
    },
    {
      id: "frame",
      label: uiText("Centrar selección"),
      group: "Vista",
      shortcut: shortcuts.frame,
      disabled: !selected,
      run: () => navigationRef.current?.frame?.(state.selection),
    },
    {
      id: "hierarchy",
      label: uiText("Mostrar u ocultar el árbol"),
      group: "Interfaz",
      shortcut: shortcuts.hierarchy,
      run: () => setHierarchyOpen((v) => !v),
    },
    {
      id: "budget",
      label: uiText("Presupuesto PDF"),
      group: "Exportar",
      disabled: !doc,
      run: () => setDialog("budget"),
    },
    {
      id: "film",
      label: uiText("Editar secuencia de vídeo"),
      group: "Exportar",
      disabled: !doc,
      run: openFilm,
    },
    {
      id: "export",
      label: uiText("Exportar proyecto"),
      group: "Exportar",
      disabled: !doc,
      run: () => setDialog("export"),
    },
    {
      id: "outputs",
      label: uiText("Historial de exportaciones"),
      group: "Archivos",
      run: () => setDialog("outputs"),
    },
    {
      id: "recovery",
      label: uiText("Recuperar un proyecto"),
      group: "Archivos",
      run: () => setDialog("recovery"),
    },
    {
      id: "catalogs",
      label: uiText("Gestionar catálogos"),
      group: "Recursos",
      run: () => setDialog("catalog-manager"),
    },
    {
      id: "settings",
      label: uiText("Configuración"),
      group: "Interfaz",
      run: () => setDialog("settings"),
    },
    {
      id: "help",
      label: uiText("Atajos y navegación"),
      group: "Interfaz",
      shortcut: shortcuts.help,
      run: () => setDialog("shortcuts"),
    },
  ].map((a) => ({ ...a, disabled: a.disabled || !!busy || videoActive }));
  useCommandAPI(actionList);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || busy || videoActive) return;
      if (matches(e, "palette", shortcuts)) {
        e.preventDefault();
        setDialog((d) => (d === "palette" ? null : "palette"));
      } else if (matches(e, "hierarchy", shortcuts)) {
        e.preventDefault();
        setHierarchyOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [shortcuts, busy, videoActive]);
  return { actionList };
}
export type EditorActions = ReturnType<typeof useEditorActions>;
