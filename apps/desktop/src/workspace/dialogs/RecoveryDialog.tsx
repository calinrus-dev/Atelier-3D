import { DialogBox } from "../../EditorChrome";
import { RecoveryPanel } from "../../RecoveryPanel";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { ProjectCommands } from "../useProjectCommands";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<ProjectCommands, "openDoc" | "refresh">;

export function RecoveryDialog(props: Input) {
  const { dialog, setDialog, openDoc, refresh } = props;
  return (
    <DialogBox
      title="Recuperación de proyectos"
      description="Abre una copia de recuperación sin sustituir el proyecto original."
      open={dialog === "recovery"}
      onClose={() => setDialog(null)}
    >
      <RecoveryPanel
        onOpen={(d) => {
          openDoc(d);
          setDialog(null);
          void refresh();
        }}
      />
    </DialogBox>
  );
}
