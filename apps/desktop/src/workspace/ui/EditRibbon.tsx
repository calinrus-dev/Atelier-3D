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
      <RibbonGroup title="Insertar">
        <button
          onClick={() => void run("Importando…", choose)}
          disabled={!!busy}
        >
          + Importar modelo
        </button>
        <CommandMenu label="+ Añadir" title="Añadir a la escena" closeOnAction>
          <button
            onClick={() => {
              setRoomEditId(null);
              setRoom(defaultRoom);
              setDialog("room");
            }}
          >
            Estancia con medidas
          </button>
          <button onClick={() => setDialog("templates")}>
            Plantilla amueblada
          </button>
          <button onClick={() => setDialog("catalog")}>
            Mueble del catálogo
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
            Dibujar pared
          </button>
        </CommandMenu>
        <button onClick={() => setDialog("catalog")}>
          Catálogo <small>{catalogItems.length}</small>
        </button>
      </RibbonGroup>
      <RibbonGroup title="Transformar">
        {(["select", "translate", "rotate", "scale"] as const).map((m, i) => (
          <button
            key={m}
            title={`${["Seleccionar", "Mover", "Girar", "Tamaño"][i]} · ${shortcutLabel(shortcuts[(["select", "move", "rotate", "scale"] as const)[i]])}`}
            aria-pressed={state.tool === m}
            onClick={() => useEditor.setState({ tool: m })}
          >
            {["Seleccionar", "Mover", "Girar", "Tamaño"][i]}
          </button>
        ))}
      </RibbonGroup>
      <RibbonGroup title="Precisión">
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
          Ajustar por puntos
        </button>
        {anchoring && (
          <label className="check">
            <input
              type="checkbox"
              checked={anchorNormal}
              onChange={(e) => setAnchorNormal(e.target.checked)}
            />
            Alinear caras
          </label>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={snap}
            onChange={(e) => setSnap(e.target.checked)}
          />
          Ajustar
        </label>
        <span
          className="placement-status"
          title="Las piezas permanecen dentro de la estancia y no atraviesan los obstáculos."
        >
          Límites activos
        </span>
      </RibbonGroup>
      <RibbonGroup title="Encuadre">
        <button
          onClick={() => {
            navigationRef.current?.frame?.(state.selection);
          }}
        >
          Centrar <kbd>{shortcutLabel(shortcuts.frame)}</kbd>
        </button>
        <button onClick={() => setFocus(!focus)}>
          {focus ? "Mostrar paneles" : "Concentración"}
        </button>
      </RibbonGroup>
    </nav>
  );
}
