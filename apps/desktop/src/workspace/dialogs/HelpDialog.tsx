import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { ShortcutHelp } from "../../ShortcutHelp";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Tutorial } from "../useTutorial";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Tutorial, "setTutorialRequest">;

export function HelpDialog(props: Input) {
  const { dialog, setDialog, setTutorialRequest } = props;
  return (
    <DialogBox
      title={uiText("Atajos y navegación")}
      description={uiText(
        "Las acciones más útiles, a un clic o con el teclado. Los atajos de herramientas se pausan mientras escribes.",
      )}
      open={dialog === "shortcuts"}
      onClose={() => setDialog(null)}
    >
      <button
        onClick={() => {
          setDialog(null);
          setTutorialRequest((n) => n + 1);
        }}
      >
        {uiText("Primeros pasos · tutorial guiado")}
      </button>
      <ShortcutHelp />
    </DialogBox>
  );
}
