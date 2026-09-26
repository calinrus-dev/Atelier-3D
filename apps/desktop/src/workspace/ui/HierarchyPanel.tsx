import { CommandMenu } from "../../CommandMenu";
import { defaultRoom } from "../../../../../packages/document";
import { SceneTree } from "../../SceneTree";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Selection } from "../useSelection";
import type { EditorSession } from "../useEditorSession";
import type { PlacementDraft } from "../usePlacementDraft";
import type { ModelImport } from "../useModelImport";
import type { Feedback } from "../useFeedback";
import type { RoomDraft } from "../useRoomDraft";
import type { ObjectCommands } from "../useObjectCommands";
import type { NavigationState } from "../useNavigationState";
import type { Transforms } from "../useTransforms";

type Input = Pick<
  WorkspaceLayout,
  | "leftWidth"
  | "hierarchyOpen"
  | "setInspectorOpen"
  | "setDialog"
  | "setDrawer"
  | "expanded"
  | "setExpanded"
  | "context"
  | "drawer"
> &
  Pick<
    Selection,
    "sceneContext" | "rooms" | "activeRoom" | "hiddenArchitecture"
  > &
  Pick<EditorSession, "state" | "doc"> &
  Pick<PlacementDraft, "setReplaceId"> &
  Pick<ModelImport, "setImportMode" | "choose"> &
  Pick<Feedback, "run" | "busy"> &
  Pick<
    RoomDraft,
    "setRoomEditId" | "setRoom" | "renaming" | "setRenaming" | "setActiveRoomId"
  > &
  Pick<ObjectCommands, "finishRename" | "moveToRoom"> &
  Pick<NavigationState, "selectTreeNode" | "compare"> &
  Pick<Transforms, "updateNode">;

export function HierarchyPanel(props: Input) {
  const {
    leftWidth,
    hierarchyOpen,
    setInspectorOpen,
    setDialog,
    setDrawer,
    expanded,
    setExpanded,
    context,
    drawer,
    sceneContext,
    rooms,
    activeRoom,
    hiddenArchitecture,
    state,
    doc,
    setReplaceId,
    setImportMode,
    choose,
    run,
    busy,
    setRoomEditId,
    setRoom,
    renaming,
    setRenaming,
    setActiveRoomId,
    finishRename,
    moveToRoom,
    selectTreeNode,
    compare,
    updateNode,
  } = props;
  if (!doc) return null;
  return (
    <aside
      className="hierarchy"
      style={{
        width: leftWidth,
        display: hierarchyOpen ? undefined : "none",
      }}
    >
      <div className="panel-heading">
        <button
          className="scene-root"
          aria-pressed={sceneContext}
          onClick={() => {
            state.select(null);
            setInspectorOpen(true);
          }}
        >
          <h2>Estancias</h2>
        </button>
        <span>{rooms.length}</span>
        <CommandMenu label="+" title="Añadir al proyecto" closeOnAction>
          <strong>
            {activeRoom ? `Añadir a ${activeRoom.name}` : "Añadir al proyecto"}
          </strong>
          <button
            onClick={() => {
              setReplaceId(null);
              setDialog("catalog");
            }}
          >
            Mueble del catálogo…
          </button>
          <button
            onClick={() => {
              setDrawer(true);
              setDialog(null);
            }}
          >
            Recurso de mi biblioteca
          </button>
          <button
            onClick={() => {
              setImportMode(activeRoom ? "furniture" : "scene");
              void run("Importando…", choose);
            }}
          >
            Importar modelo GLB / glTF / IFC…
          </button>
          <hr />
          <button
            onClick={() => {
              setRoomEditId(null);
              setRoom(defaultRoom);
              setDialog("room");
            }}
          >
            Nueva estancia…
          </button>
          <button onClick={() => setDialog("plan-import")}>
            Crear espacios desde un plano…
          </button>
        </CommandMenu>
      </div>
      <div className="tree" role="tree" aria-label="Jerarquía">
        {doc.nodes.length ? (
          <SceneTree
            doc={doc}
            rooms={rooms}
            hidden={hiddenArchitecture}
            selection={state.selection}
            expanded={expanded}
            expand={(id, open) => setExpanded((e) => ({ ...e, [id]: open }))}
            renaming={renaming}
            rename={setRenaming}
            finishRename={finishRename}
            select={selectTreeNode}
            context={context}
            disabled={!!busy || !!compare}
            toggle={(id, key) =>
              updateNode(id, (n) => {
                n[key] = !n[key];
              })
            }
            add={(id, kind) => {
              setActiveRoomId(id);
              state.select(id);
              setReplaceId(null);
              if (kind === "library") setDrawer(true);
              else if (kind === "catalog") setDialog("catalog");
              else {
                setImportMode("furniture");
                void run("Importando…", choose);
              }
            }}
            move={(id, room) =>
              void run("Moviendo a estancia…", () => moveToRoom(id, room))
            }
          />
        ) : (
          <p className="empty">
            Añade una estancia, un mueble o un archivo GLB.
          </p>
        )}
      </div>
      <div className="panel-foot">
        <button onClick={() => setDrawer(!drawer)}>
          {drawer ? "Ocultar" : "Mostrar"} biblioteca
        </button>
      </div>
    </aside>
  );
}
