import { t as uiText } from "../../../../../packages/i18n";
import { RibbonGroup, CommandMenu } from "../../CommandMenu";
import { defaultRoom } from "../../../../../packages/document";
import { shortcutLabel } from "../../../../../packages/viewer-runtime/shortcuts";
import { useEditor } from "../../store";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { NavigationState } from "../useNavigationState";
import type { EditorSession } from "../useEditorSession";
import type { Feedback } from "../useFeedback";
import type { ModelImport } from "../useModelImport";
import type { RoomDraft } from "../useRoomDraft";
import type { Selection } from "../useSelection";
import type { PlacementDraft } from "../usePlacementDraft";
import type { Catalogs } from "../useCatalogs";

type Input = Pick<
  WorkspaceLayout,
  "toolTab" | "setDialog" | "setFocus" | "focus"
> &
  Pick<
    NavigationState,
    | "compare"
    | "setDrawWall"
    | "setViewMode"
    | "shortcuts"
    | "anchoring"
    | "setAnchoring"
    | "setMeasuring"
    | "anchorNormal"
    | "setAnchorNormal"
    | "snap"
    | "setSnap"
  > &
  Pick<EditorSession, "interacting" | "state" | "navigationRef"> &
  Pick<Feedback, "run" | "busy"> &
  Pick<ModelImport, "choose"> &
  Pick<RoomDraft, "setRoomEditId" | "setRoom"> &
  Pick<Selection, "activeRoom" | "selectionLocked"> &
  Pick<PlacementDraft, "setPending"> &
  Pick<Catalogs, "catalogItems">;

export function EditRibbon(props: Input) {
  const {
    toolTab,
    setDialog,
    setFocus,
    focus,
    compare,
    setDrawWall,
    setViewMode,
    shortcuts,
    anchoring,
    setAnchoring,
    setMeasuring,
    anchorNormal,
    setAnchorNormal,
    snap,
    setSnap,
    interacting,
    state,
    navigationRef,
    run,
    busy,
    choose,
    setRoomEditId,
    setRoom,
    activeRoom,
    selectionLocked,
    setPending,
    catalogItems,
  } = props;
  return (
    <nav
      id="ribbon-tools"
      role="tabpanel"
      aria-labelledby={`tab-${toolTab}`}
      className="toolbar ribbon"
      inert={!!compare || interacting}
    >
      <RibbonGroup title={uiText("Insertar")}>
        <button
          onClick={() => void run("Importando…", choose)}
          disabled={!!busy}
        >
          {uiText("+ Importar modelo")}
        </button>
        <CommandMenu
          label={uiText("+ Añadir")}
          title={uiText("Añadir a la escena")}
          closeOnAction
        >
          <button
            onClick={() => {
              setRoomEditId(null);
              setRoom(defaultRoom);
              setDialog("room");
            }}
          >
            {uiText("Estancia con medidas")}
          </button>
          <button onClick={() => setDialog("templates")}>
            {uiText("Plantilla amueblada")}
          </button>
          <button onClick={() => setDialog("catalog")}>
            {uiText("Mueble del catálogo")}
          </button>
          <button
            onClick={() => {
              setDrawWall(true);
              if (activeRoom?.roomConfig) setRoom(activeRoom.roomConfig);
              setPending(null);
              setViewMode("plan");
              state.select(null);
            }}
          >
            {uiText("Dibujar pared")}
          </button>
        </CommandMenu>
        <button onClick={() => setDialog("catalog")}>
          {uiText("Catálogo")} <small>{catalogItems.length}</small>
        </button>
      </RibbonGroup>
      <RibbonGroup title={uiText("Transformar")}>
        {(["select", "translate", "rotate", "scale"] as const).map((m, i) => (
          <button
            key={m}
            title={uiText("{0} · {1}", [
              [
                uiText("Seleccionar"),
                uiText("Mover"),
                uiText("Girar"),
                uiText("Tamaño"),
              ][i],
              shortcutLabel(
                shortcuts[(["select", "move", "rotate", "scale"] as const)[i]],
              ),
            ])}
            aria-pressed={state.tool === m}
            onClick={() => useEditor.setState({ tool: m })}
          >
            {
              [
                uiText("Seleccionar"),
                uiText("Mover"),
                uiText("Girar"),
                uiText("Tamaño"),
              ][i]
            }
          </button>
        ))}
      </RibbonGroup>
      <RibbonGroup title={uiText("Precisión")}>
        <button
          disabled={!state.selection.length || selectionLocked}
          aria-pressed={anchoring}
          onClick={() => {
            setAnchoring(!anchoring);
            setMeasuring(false);
            setDrawWall(false);
            setPending(null);
            setViewMode("scene");
          }}
        >
          {uiText("Ajustar por puntos")}
        </button>
        {anchoring && (
          <label className="check">
            <input
              type="checkbox"
              checked={anchorNormal}
              onChange={(e) => setAnchorNormal(e.target.checked)}
            />
            {uiText("Alinear caras")}
          </label>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={snap}
            onChange={(e) => setSnap(e.target.checked)}
          />
          {uiText("Ajustar")}
        </label>
        <span
          className="placement-status"
          title={uiText(
            "Las piezas permanecen dentro de la estancia y no atraviesan los obstáculos.",
          )}
        >
          {uiText("Límites activos")}
        </span>
      </RibbonGroup>
      <RibbonGroup title={uiText("Encuadre")}>
        <button
          onClick={() => {
            navigationRef.current?.frame?.(state.selection);
          }}
        >
          {uiText("Centrar")} <kbd>{shortcutLabel(shortcuts.frame)}</kbd>
        </button>
        <button onClick={() => setFocus(!focus)}>
          {focus ? uiText("Mostrar paneles") : uiText("Concentración")}
        </button>
      </RibbonGroup>
    </nav>
  );
}
