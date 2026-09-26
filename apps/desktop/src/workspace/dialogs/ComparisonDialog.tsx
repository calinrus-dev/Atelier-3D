import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { ComparisonPanel } from "../../ComparisonPanel";
import { cache } from "../scene-cache";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { Selection } from "../useSelection";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "doc" | "state" | "built"> &
  Pick<Selection, "hiddenArchitecture" | "rooms">;

export function ComparisonDialog(props: Input) {
  const { dialog, setDialog, doc, state, built, hiddenArchitecture, rooms } =
    props;
  return (
    <DialogBox
      title={uiText("Comparar modelos")}
      description={uiText(
        "Elige dos piezas o estancias y examínalas sin modificar su colocación.",
      )}
      open={dialog === "comparison"}
      onClose={() => setDialog(null)}
    >
      {doc && (
        <ComparisonPanel
          document={doc}
          cache={cache}
          selection={state.selection}
          built={built}
          targets={doc.nodes.filter(
            (n) =>
              !hiddenArchitecture.has(n.id) &&
              (n.catalogId ||
                rooms.some((r) => r.id === n.id || r.id === n.parentId)),
          )}
        />
      )}
    </DialogBox>
  );
}
