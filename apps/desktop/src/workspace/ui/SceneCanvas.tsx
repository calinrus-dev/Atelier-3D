import { applyMeasurementEdit } from "../../../../../packages/document/dimensions";
import { t as uiText } from "../../../../../packages/i18n";
import { Viewport } from "../../../../../packages/viewer-runtime/Viewport";
import { defaultLighting, defaultRoom } from "../../../../../packages/document";
import { Vector3 } from "three";
import { native } from "../../backend";
import { cache } from "../scene-cache";
import type { EditorSession } from "../useEditorSession";
import type { NavigationState } from "../useNavigationState";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { PlacementDraft } from "../usePlacementDraft";
import type { Feedback } from "../useFeedback";
import type { WorkspaceVideo } from "../useWorkspaceVideo";
import type { Selection } from "../useSelection";
import type { Placement } from "../usePlacement";
import type { RoomDraft } from "../useRoomDraft";
import type { ArchitectureCommands } from "../useArchitectureCommands";
import type { Scenarios } from "../useScenarios";
import type { WebExport } from "../useWebExport";
import type { Transforms } from "../useTransforms";
import type { ModelImport } from "../useModelImport";
import type { ComponentProps } from "react";
import { PlacementBar } from "./PlacementBar";
import {
  applyLiveEdit,
  editableFurnitureId,
  type LiveEditAction,
} from "../../../../../packages/scene-core/live-edit";
import { useEditor } from "../../store";
import { similarItems } from "../../catalog";
import type { Catalogs } from "../useCatalogs";

type Input = Pick<
  EditorSession,
  | "state"
  | "doc"
  | "built"
  | "setInteracting"
  | "onReady"
  | "onMaterials"
  | "camera"
  | "onCamera"
  | "navigationReady"
> &
  Pick<
    NavigationState,
    | "anchoring"
    | "drawWall"
    | "measuring"
    | "viewMode"
    | "anchorNormal"
    | "setAnchoring"
    | "measurementUnit"
    | "navigationSettings"
    | "changeNavigation"
    | "setViewMode"
    | "selectNode"
    | "compare"
    | "proportions"
    | "isolated"
    | "snap"
  > &
  Pick<
    WorkspaceLayout,
    "dialog" | "contextMenu" | "context" | "showGrid" | "setDialog"
  > &
  Pick<PlacementDraft, "pending" | "setPending"> &
  Pick<Feedback, "busy" | "run" | "error" | "setError"> &
  Pick<WorkspaceVideo, "videoActive"> &
  Pick<Selection, "activeRoom" | "selectedRoots"> &
  Pick<
    Placement,
    "insertionValidator" | "commitPlacement" | "swapWithCatalog"
  > &
  Pick<Catalogs, "catalogItems"> &
  Pick<RoomDraft, "room" | "setRoomEditId" | "setRoom"> &
  Pick<ArchitectureCommands, "finishWall"> &
  Pick<Scenarios, "displayed"> &
  Pick<WebExport, "exportWeb"> &
  Pick<Transforms, "transforms" | "checkPlacement"> &
  Pick<ModelImport, "choose" | "demo"> &
  ComponentProps<typeof PlacementBar>;

export function SceneCanvas(props: Input) {
  const {
    state,
    doc,
    built,
    setInteracting,
    onReady,
    onMaterials,
    camera,
    onCamera,
    navigationReady,
    anchoring,
    drawWall,
    measuring,
    viewMode,
    anchorNormal,
    setAnchoring,
    measurementUnit,
    navigationSettings,
    changeNavigation,
    setViewMode,
    selectNode,
    compare,
    proportions,
    isolated,
    snap,
    dialog,
    contextMenu,
    context,
    showGrid,
    setDialog,
    pending,
    setPending,
    busy,
    run,
    error,
    setError,
    videoActive,
    activeRoom,
    selectedRoots,
    insertionValidator,
    commitPlacement,
    swapWithCatalog,
    catalogItems,
    room,
    setRoomEditId,
    setRoom,
    finishWall,
    displayed,
    exportWeb,
    transforms,
    checkPlacement,
    choose,
    demo,
  } = props;
  if (!doc || !displayed) return null;

  const swapCandidates = (nodeId: string) => {
    const node = doc.nodes.find((n) => n.id === nodeId);
    const current = node?.catalogId
      ? catalogItems.find((i) => i.id === node.catalogId)
      : undefined;
    if (!current) return [];
    return similarItems(catalogItems, current).map((i) => ({
      id: i.id,
      label: i.name,
    }));
  };
  const handleLiveEdit = (action: LiveEditAction): boolean => {
    if (!built || compare) return false;
    try {
      if (action.kind === "swap") {
        const target = editableFurnitureId(doc, action.nodeId);
        if (!target)
          throw Error(
            uiText("El elemento seleccionado no se puede sustituir."),
          );
        void run(uiText("Sustituyendo pieza…"), () =>
          swapWithCatalog(target, action.replacementId),
        );
        return true;
      }
      // Two presses can land between renders; always edit the current project.
      const current = useEditor.getState().document ?? doc;
      const next = applyLiveEdit(current, action, built.map);
      state.commit((draft) => {
        draft.nodes = next.nodes;
      });
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      return false;
    }
  };

  return (
    <main className="viewport">
      <PlacementBar {...props} />
      <Viewport
        onVariant={(id, value) =>
          state.commit((d) => {
            d.selections[id] = value;
          })
        }
        onLiveEdit={handleLiveEdit}
        onMaterials={onMaterials}
        liveMessage={error || busy}
        liveHistory={{
          canUndo: state.past.length > 0,
          canRedo: state.future.length > 0,
          undo: state.undo,
          redo: state.redo,
        }}
        swapCandidates={swapCandidates}
        anchor={
          anchoring &&
          !dialog &&
          !pending &&
          !drawWall &&
          !measuring &&
          viewMode !== "walk"
            ? {
                align: anchorNormal,
                onDone: () => setAnchoring(false),
              }
            : undefined
        }
        measureMode={measuring && (doc.measurements?.length ?? 0) < 100}
        onMeasure={(a, b) =>
          state.commit((d) => {
            applyMeasurementEdit(d, {
              action: "insert",
              unit: measurementUnit,
              projection: viewMode === "plan" ? "plan" : "spatial",
              offset: viewMode === "plan" ? 0.2 : undefined,
              a,
              b,
            });
          })
        }
        navigationSettings={navigationSettings}
        onNavigationSettings={changeNavigation}
        inputDisabled={!!dialog || !!contextMenu || !!busy || videoActive}
        roomId={activeRoom?.id}
        viewMode={viewMode}
        onViewMode={setViewMode}
        cutaway={doc.lighting?.cutaway ?? true}
        onCutaway={(cutaway) =>
          state.commit((d) => {
            d.lighting = {
              ...(d.lighting ?? defaultLighting),
              cutaway,
            };
          })
        }
        placement={
          pending
            ? {
                object: pending.built.group,
                support: pending.support,
                angle: pending.angle,
                onValidate: insertionValidator,
                floorHeight: activeRoom
                  ? (built?.map
                      .get(activeRoom.id)
                      ?.getWorldPosition(new Vector3()).y ?? 0)
                  : 0,
                ceilingHeight:
                  (activeRoom?.roomConfig?.height ?? 2.7) +
                  (activeRoom
                    ? (built?.map
                        .get(activeRoom.id)
                        ?.getWorldPosition(new Vector3()).y ?? 0)
                    : 0),
                onPlace: (matrix) => {
                  if (!busy)
                    void run(uiText("Colocando modelo…"), () =>
                      commitPlacement(matrix),
                    );
                },
                onCancel: () => setPending(null),
              }
            : null
        }
        wallDrawing={
          drawWall
            ? {
                floorHeight: activeRoom
                  ? (built?.map
                      .get(activeRoom.id)
                      ?.getWorldPosition(new Vector3()).y ??
                    activeRoom.matrix[13])
                  : 0,
                height: room.height,
                thickness: room.thickness,
                onComplete: finishWall,
              }
            : null
        }
        document={displayed}
        onOpenXRBrowser={
          native
            ? () =>
                void run(uiText("Preparando vista en navegador…"), () =>
                  exportWeb(true),
                )
            : undefined
        }
        cache={cache}
        selection={state.selection}
        onSelect={selectNode}
        onContext={context}
        onTransforms={
          compare ||
          (selectedRoots.some((n) => n.roomConfig) && state.tool === "scale")
            ? undefined
            : transforms
        }
        onTransformError={setError}
        onValidateTransforms={checkPlacement}
        onInteractionChange={setInteracting}
        proportions={proportions}
        mode={state.tool}
        onReady={onReady}
        camera={camera}
        onCamera={onCamera}
        onSaveView={(name, camera, mode) =>
          state.commit((d) => {
            d.views ??= [];
            d.views.push({
              id: crypto.randomUUID(),
              name,
              camera,
              mode,
              published: false,
              roomId: activeRoom?.id,
            });
          })
        }
        onRemoveView={(id) =>
          state.commit((d) => {
            d.views = d.views?.filter((v) => v.id !== id);
          })
        }
        onRenameView={(id, name) =>
          state.commit((d) => {
            const v = d.views?.find((v) => v.id === id);
            if (v) v.name = name;
          })
        }
        onPublishView={(id, value) =>
          state.commit((d) => {
            const v = d.views?.find((v) => v.id === id);
            if (v) v.published = value;
          })
        }
        onEditView={(id, patch) =>
          state.commit((d) => {
            const v = d.views?.find((v) => v.id === id);
            if (v) Object.assign(v, patch);
          })
        }
        onOrderView={(id, direction) =>
          state.commit((d) => {
            const i = d.views?.findIndex((v) => v.id === id) ?? -1;
            if (
              d.views &&
              i >= 0 &&
              i + direction >= 0 &&
              i + direction < d.views.length
            ) {
              const [v] = d.views.splice(i, 1);
              d.views.splice(i + direction, 0, v);
            }
          })
        }
        onNavigationReady={navigationReady}
        guides={showGrid && !compare}
        isolated={isolated}
        snap={snap}
      />
      {!doc.nodes.length && (
        <div className="viewport-empty">
          <h2>{uiText("Escena vacía")}</h2>
          <button
            onClick={() => {
              setRoomEditId(null);
              setRoom(defaultRoom);
              setDialog("room");
            }}
          >
            {uiText("Crear estancia")}
          </button>
          <button onClick={() => setDialog("templates")}>
            {uiText("Elegir plantilla")}
          </button>
          <button
            className="primary"
            onClick={() => void run("Importando…", choose)}
          >
            {uiText("Importar modelo")}
          </button>
          <button onClick={() => void run(uiText("Cargando demo…"), demo)}>
            {uiText("Abrir salón de ejemplo")}
          </button>
        </div>
      )}
    </main>
  );
}
