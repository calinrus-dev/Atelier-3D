import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { BudgetPanel } from "../../BudgetPanel";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { ProjectCommands } from "../useProjectCommands";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "doc" | "state" | "cameraRef"> &
  Pick<ProjectCommands, "renderImage">;

export function BudgetDialog(props: Input) {
  const { dialog, setDialog, doc, state, cameraRef, renderImage } = props;
  return (
    <DialogBox
      title={uiText("Presupuesto")}
      description={uiText(
        "Cantidades y precios del proyecto, con captura de la vista actual.",
      )}
      open={dialog === "budget"}
      onClose={() => setDialog(null)}
    >
      {doc && (
        <BudgetPanel
          doc={doc}
          commit={state.commit}
          capture={() =>
            renderImage(
              { ...doc, camera: cameraRef.current ?? doc.camera },
              1400,
              900,
            )
          }
        />
      )}
    </DialogBox>
  );
}
