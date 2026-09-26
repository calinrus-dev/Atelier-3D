import { DialogBox } from "../../EditorChrome";
import { RoomControls } from "../../RoomControls";
import type { RoomDraft } from "../useRoomDraft";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Feedback } from "../useFeedback";
import type { ArchitectureCommands } from "../useArchitectureCommands";

type Input = Pick<RoomDraft, "roomEditId" | "room" | "setRoom"> &
  Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Feedback, "run"> &
  Pick<ArchitectureCommands, "addRoom">;

export function RoomDialog(props: Input) {
  const { roomEditId, room, setRoom, dialog, setDialog, run, addRoom } = props;
  return (
    <DialogBox
      title={roomEditId ? "Medidas de estancia" : "Nueva estancia"}
      description="Dimensiones interiores, paredes y techo. Los muebles conservan sus medidas al redimensionar la estancia."
      open={dialog === "room"}
      onClose={() => setDialog(null)}
      footer={
        <button
          className="primary"
          onClick={() => void run("Creando habitación…", addRoom)}
        >
          {roomEditId ? "Aplicar medidas" : "Crear estancia"}
        </button>
      }
    >
      <RoomControls value={room} onChange={setRoom} />
    </DialogBox>
  );
}
