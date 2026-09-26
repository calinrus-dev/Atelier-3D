import { GuidedTutorial } from "../../GuidedTutorial";
import type { Tutorial } from "../useTutorial";
import type { EditorSession } from "../useEditorSession";
import type { Feedback } from "../useFeedback";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { ExportSettings } from "../useExportSettings";

type Input = Pick<
  Tutorial,
  "tutorialRequest" | "startTutorial" | "tutorialAction"
> &
  Pick<EditorSession, "doc" | "state" | "cameraDirty" | "page"> &
  Pick<Feedback, "busy"> &
  Pick<WorkspaceLayout, "dialog"> &
  Pick<ExportSettings, "presentation" | "output">;

export function WorkspaceTutorial(props: Input) {
  const {
    tutorialRequest,
    startTutorial,
    tutorialAction,
    doc,
    state,
    cameraDirty,
    page,
    busy,
    dialog,
    presentation,
    output,
  } = props;
  return (
    <GuidedTutorial
      request={tutorialRequest}
      doc={doc}
      saved={state.saved}
      cameraDirty={cameraDirty}
      busy={!!busy}
      blocked={!!dialog || page !== "editor"}
      presenting={!!presentation}
      outputId={output?.id}
      onStart={startTutorial}
      onAction={tutorialAction}
    />
  );
}
