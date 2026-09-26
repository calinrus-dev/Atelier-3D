import { SceneInspector } from "../../SceneInspector";
import { fitCamera } from "../../../../../packages/viewer-runtime/render";
import { defaultRoom } from "../../../../../packages/document";
import { cache } from "../scene-cache";
import type { EditorSession } from "../useEditorSession";
import type { Selection } from "../useSelection";
import type { RoomDraft } from "../useRoomDraft";
import type { NavigationState } from "../useNavigationState";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Feedback } from "../useFeedback";
import type { ModelImport } from "../useModelImport";
import type { PlacementDraft } from "../usePlacementDraft";

type Input = Pick<EditorSession, "doc" | "built" | "state" | "setCamera"> &
  Pick<Selection, "activeRoom" | "rooms" | "roomSurfaces"> &
  Pick<
    RoomDraft,
    "setActiveRoomId" | "setRenaming" | "setRoom" | "setRoomEditId"
  > &
  Pick<
    NavigationState,
    "selectTreeNode" | "setSlot" | "setDrawWall" | "setViewMode"
  > &
  Pick<WorkspaceLayout, "setDialog" | "setContextMenu" | "rightWidth"> &
  Pick<Feedback, "run"> &
  Pick<ModelImport, "choose"> &
  Pick<PlacementDraft, "setPending">;

export function SceneSettings(props: Input) {
  const {
    doc,
    built,
    state,
    setCamera,
    activeRoom,
    rooms,
    roomSurfaces,
    setActiveRoomId,
    setRenaming,
    setRoom,
    setRoomEditId,
    selectTreeNode,
    setSlot,
    setDrawWall,
    setViewMode,
    setDialog,
    setContextMenu,
    rightWidth,
    run,
    choose,
    setPending,
  } = props;
  return (
    doc && (
      <SceneInspector
        cache={cache}
        map={built?.map}
        selectMany={state.selectMany}
        doc={doc}
        room={activeRoom}
        rooms={rooms}
        surfaces={roomSurfaces}
        selection={state.selection}
        commit={state.commit}
        select={(id) => {
          setActiveRoomId(id);
          selectTreeNode(id);
        }}
        selectSurface={(id) => {
          state.select(id);
          setSlot(0);
        }}
        catalog={() => setDialog("catalog")}
        importModel={() => void run("Importando…", choose)}
        rename={() => {
          if (activeRoom) {
            state.select(activeRoom.id);
            setRenaming({ id: activeRoom.id, value: activeRoom.name });
          }
        }}
        frame={() => {
          if (activeRoom) {
            state.select(activeRoom.id);
            const obj = built?.map.get(activeRoom.id);
            if (obj) setCamera(fitCamera(obj));
          }
        }}
        drawWall={() => {
          setDrawWall(true);
          if (activeRoom?.roomConfig) setRoom(activeRoom.roomConfig);
          setPending(null);
          setViewMode("plan");
          state.select(null);
        }}
        newRoom={() => {
          setRoomEditId(null);
          setRoom(defaultRoom);
          setDialog("room");
        }}
        walk={() => setViewMode("walk")}
        more={() => {
          if (activeRoom) {
            state.select(activeRoom.id);
            setContextMenu({ x: window.innerWidth - rightWidth - 10, y: 220 });
          }
        }}
      />
    )
  );
}
