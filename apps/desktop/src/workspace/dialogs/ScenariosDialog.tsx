import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { ScenariosPanel } from "../../ScenariosPanel";
import { cache } from "../scene-cache";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "doc" | "cameraRef" | "state">;

export function ScenariosDialog(props: Input) {
  const { dialog, setDialog, doc, cameraRef, state } = props;
  return (
    <DialogBox
      title={uiText("Escenarios")}
      description={uiText("Compara y recupera estados completos de la escena")}
      open={dialog === "scenarios"}
      onClose={() => setDialog(null)}
    >
      {dialog === "scenarios" && doc && (
        <ScenariosPanel
          document={doc}
          cache={cache}
          camera={cameraRef.current ?? doc.camera}
          onChange={state.commit}
        />
      )}
    </DialogBox>
  );
}
