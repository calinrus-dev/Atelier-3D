import { t as uiText } from "../../../../packages/i18n";
import {
  configureRoom,
  wallMatrix,
} from "../../../../packages/scene-core/architecture";
import { roomNodes, type RoomTemplate, makeTemplate } from "../templates";
import { Box3, Matrix4, Vector3 } from "three";
import { playSound } from "../../../../packages/ui/sound";
import { saveProject } from "../backend";
import { defaultRoom } from "../../../../packages/document";
import type { RoomDraft } from "./useRoomDraft";
import type { EditorSession } from "./useEditorSession";
import type { Selection } from "./useSelection";
import type { NavigationState } from "./useNavigationState";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { ProjectCommands } from "./useProjectCommands";
import type { Catalogs } from "./useCatalogs";
import type { Feedback } from "./useFeedback";

type Input = Pick<RoomDraft, "roomEditId" | "room" | "setActiveRoomId"> &
  Pick<EditorSession, "state" | "built" | "doc" | "frameRoom"> &
  Pick<Selection, "rooms" | "activeRoom"> &
  Pick<NavigationState, "setViewMode" | "setDrawWall"> &
  Pick<WorkspaceLayout, "setDialog"> &
  Pick<ProjectCommands, "save" | "openDoc"> &
  Pick<Catalogs, "setTemplateProgress"> &
  Pick<Feedback, "run">;

export function useArchitectureCommands(props: Input) {
  const {
    roomEditId,
    room,
    setActiveRoomId,
    state,
    built,
    doc,
    frameRoom,
    rooms,
    activeRoom,
    setViewMode,
    setDrawWall,
    setDialog,
    save,
    openDoc,
    setTemplateProgress,
    run,
  } = props;
  const addRoom = async () => {
    if (roomEditId) {
      state.commit((d) => configureRoom(d.nodes, roomEditId, room));
      state.select(roomEditId);
    } else {
      const part = await roomNodes(room);
      const root = part.nodes.find((n) => n.id === part.rootId)!;
      root.name = `Estancia ${rooms.length + 1}`;
      if (built && doc?.nodes.length) {
        const box = new Box3().setFromObject(built.group);
        root.matrix = new Matrix4()
          .makeTranslation(box.max.x + room.width / 2 + 1, 0, 0)
          .toArray();
      }
      setActiveRoomId(part.rootId);
      frameRoom.current = part.rootId;
      state.commit((d) => {
        d.nodes.push(...part.nodes);
        Object.assign(d.resources, part.resources);
      });
      state.select(part.rootId);
    }
    setViewMode("scene");
    setDialog(null);
    playSound("place");
  };
  const createTemplate = async (template: RoomTemplate) => {
    if (doc && doc !== state.saved) await save();
    setTemplateProgress({ done: 0, total: template.items.length });
    const next = await makeTemplate(template, (done, total) =>
      setTemplateProgress({ done, total }),
    );
    await saveProject(next);
    openDoc(next);
    setViewMode("scene");
    setDialog(null);
    setTemplateProgress({ done: 0, total: 0 });
    playSound("complete");
  };
  const finishWall = (a: Vector3, b: Vector3) => {
    void run(uiText("Creando pared…"), async () => {
      const part = await roomNodes(defaultRoom),
        wall = part.nodes.find((n) => n.surfaceRole === "north")!;
      wall.name = "Pared";
      wall.parentId = null;
      wall.surfaceRole = "wall";
      wall.locked = false;
      wall.matrix = wallMatrix(a, b, room.height, room.thickness).toArray();
      wall.wallConfig = {
        length: a.distanceTo(b),
        height: room.height,
        thickness: room.thickness,
      };
      if (activeRoom) {
        wall.parentId = activeRoom.id;
        const parent = built?.map.get(activeRoom.id);
        if (parent)
          wall.matrix = new Matrix4()
            .copy(parent.matrixWorld)
            .invert()
            .multiply(new Matrix4().fromArray(wall.matrix))
            .toArray();
      }
      state.commit((d) => {
        d.nodes.push(wall);
        Object.assign(d.resources, part.resources);
      });
      state.select(wall.id);
      setDrawWall(false);
      playSound("place");
    });
  };
  return { addRoom, createTemplate, finishWall };
}
export type ArchitectureCommands = ReturnType<typeof useArchitectureCommands>;
