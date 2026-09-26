import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { ActionPalette } from "../../ActionPalette";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorActions } from "../useEditorActions";
import type { Feedback } from "../useFeedback";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorActions, "actionList"> &
  Pick<Feedback, "setError">;

export function PaletteDialog(props: Input) {
  const { dialog, setDialog, actionList, setError } = props;
  return (
    <DialogBox
      title={uiText("Buscar acciones")}
      description={uiText("Acciones disponibles en el contexto actual.")}
      open={dialog === "palette"}
      onClose={() => setDialog(null)}
    >
      <ActionPalette
        actions={actionList}
        onClose={() => setDialog(null)}
        onError={setError}
      />
    </DialogBox>
  );
}
