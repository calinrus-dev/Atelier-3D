import { RibbonGroup } from "../../CommandMenu";
import { defaultRoom } from "../../../../../packages/document";
import { filmDuration, makeShot } from "../../../../../packages/document/film";
import { native, invoke } from "../../backend";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { NavigationState } from "../useNavigationState";
import type { EditorSession } from "../useEditorSession";
import type { RoomDraft } from "../useRoomDraft";
import type { Selection } from "../useSelection";
import type { PlacementDraft } from "../usePlacementDraft";
import type { Film } from "../useFilm";
import type { Feedback } from "../useFeedback";
import type { ExportSettings } from "../useExportSettings";

type Input = Pick<
  WorkspaceLayout,
  | "toolTab"
  | "setDialog"
  | "setInspectorOpen"
  | "showGrid"
  | "setShowGrid"
  | "inspectorOpen"
  | "setFocus"
  | "focus"
> &
  Pick<NavigationState, "compare" | "setDrawWall" | "setViewMode" | "setSlot"> &
  Pick<EditorSession, "interacting" | "state" | "doc" | "cameraRef"> &
  Pick<RoomDraft, "setRoomEditId" | "setRoom"> &
  Pick<Selection, "activeRoom" | "roomSurfaces" | "multiple" | "selected"> &
  Pick<PlacementDraft, "setPending"> &
  Pick<Film, "openFilm"> &
  Pick<Feedback, "setNotice"> &
  Pick<ExportSettings, "setVideoSource" | "setEncoder">;

export function ContextRibbon(props: Input) {
  const {
    toolTab,
    setDialog,
    setInspectorOpen,
    showGrid,
    setShowGrid,
    inspectorOpen,
    setFocus,
    focus,
    compare,
    setDrawWall,
    setViewMode,
    setSlot,
    interacting,
    state,
    doc,
    cameraRef,
    setRoomEditId,
    setRoom,
    activeRoom,
    roomSurfaces,
    multiple,
    selected,
    setPending,
    openFilm,
    setNotice,
    setVideoSource,
    setEncoder,
  } = props;
  if (!doc) return null;
  return (
    <nav
      id="ribbon-tools"
      role="tabpanel"
      aria-labelledby={`tab-${toolTab}`}
      className="toolbar contextual-toolbar ribbon"
      inert={!!compare || interacting}
    >
      {toolTab === "room" ? (
        <>
          <RibbonGroup title="Construir">
            <button
              onClick={() => {
                setRoomEditId(null);
                setRoom(defaultRoom);
                setDialog("room");
              }}
            >
              + Nueva estancia
            </button>
            <button
              onClick={() => {
                setDialog("templates");
              }}
            >
              Plantillas amuebladas
            </button>
            <button
              disabled={!activeRoom?.roomConfig}
              onClick={() => {
                setRoomEditId(activeRoom!.id);
                setRoom(activeRoom!.roomConfig!);
                setDialog("room");
              }}
            >
              Medidas y paredes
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
              Dibujar tabique
            </button>
          </RibbonGroup>
          <RibbonGroup title="Superficies">
            {["floor", "ceiling", "north"].map((role, i) => (
              <button
                key={role}
                disabled={!roomSurfaces.some((n) => n.surfaceRole === role)}
                onClick={() => {
                  state.select(
                    roomSurfaces.find((n) => n.surfaceRole === role)!.id,
                  );
                  setInspectorOpen(true);
                  setSlot(0);
                }}
              >
                {["Suelo", "Techo", "Pintura y acabados"][i]}
              </button>
            ))}
          </RibbonGroup>
        </>
      ) : toolTab === "view" ? (
        <>
          <RibbonGroup title="Precisión">
            <button onClick={() => setDialog("precision")}>
              Medir y seccionar…
            </button>
          </RibbonGroup>
          <RibbonGroup title="Cámara">
            <button onClick={() => setViewMode("scene")}>
              Escena completa
            </button>
            <button
              disabled={!state.selection.length}
              onClick={() => setViewMode("product")}
            >
              {multiple ? "Ver selección" : "Ver mueble"}
            </button>
            <button onClick={() => setViewMode("plan")}>Vista superior</button>
            <button onClick={() => setViewMode("walk")}>Primera persona</button>
          </RibbonGroup>
          <RibbonGroup title="Comparar">
            <button
              disabled={!doc.nodes.length}
              onClick={() => setDialog("comparison")}
            >
              Comparar modelos
            </button>
          </RibbonGroup>
          <RibbonGroup title="Distribución">
            <button
              aria-pressed={showGrid}
              onClick={() => setShowGrid(!showGrid)}
            >
              Cuadrícula
            </button>
            <button onClick={() => setInspectorOpen(!inspectorOpen)}>
              Inspector
            </button>
            <button onClick={() => setFocus(!focus)}>Concentración</button>
          </RibbonGroup>
        </>
      ) : (
        <>
          <RibbonGroup title="Secuencia">
            <button className="primary" onClick={openFilm}>
              Secuencia de vídeo…
            </button>
            <span>
              {doc.film?.shots.filter((s) => s.enabled).length ?? 0} planos ·{" "}
              {filmDuration(doc.film?.shots ?? []).toFixed(1)} s
            </span>
            <button
              disabled={!selected || (doc.film?.shots.length ?? 0) >= 60}
              onClick={() => {
                state.commit((d) => {
                  d.film ??= { shots: [] };
                  d.film.shots.push({
                    ...makeShot(selected!.id, "saved"),
                    camera: structuredClone(cameraRef.current ?? d.camera),
                  });
                });
                setNotice("Vista añadida a la secuencia.");
              }}
            >
              Guardar esta vista
            </button>
          </RibbonGroup>
          <RibbonGroup title="Salida">
            <button
              onClick={() => {
                setVideoSource(
                  doc.film?.shots.some((s) => s.enabled) ? "sequence" : "orbit",
                );
                setDialog("export");
                if (native)
                  void invoke<{ version: string }>("encoder_probe")
                    .then((r) => setEncoder(r.version))
                    .catch((e) => setEncoder(String(e)));
              }}
            >
              Exportar vídeo…
            </button>
          </RibbonGroup>
        </>
      )}
    </nav>
  );
}
