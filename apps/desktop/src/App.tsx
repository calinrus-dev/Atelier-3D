import { useWorkspace } from "./workspace/useWorkspace";
import { WorkspaceTutorial } from "./workspace/ui/WorkspaceTutorial";
import { ImportInput } from "./workspace/ui/ImportInput";
import { ProjectHome } from "./workspace/ui/ProjectHome";
import { EditorShell } from "./workspace/ui/EditorShell";
import { WorkspaceContextMenu } from "./workspace/ui/WorkspaceContextMenu";
import { PresentationOverlay } from "./workspace/ui/PresentationOverlay";
import { WebPreviewOverlay } from "./workspace/ui/WebPreviewOverlay";
import { WorkspaceFeedback } from "./workspace/ui/WorkspaceFeedback";
import { ProjectDialog } from "./workspace/dialogs/ProjectDialog";
import { WorkspaceDialogs } from "./workspace/dialogs/WorkspaceDialogs";

/** Application composition. Editing and persistence are owned by workspace services. */
export function App() {
  const workspace = useWorkspace();
  return (
    <>
      <WorkspaceTutorial {...workspace} />
      <ImportInput {...workspace} />
      {workspace.page === "home" ? (
        <ProjectHome {...workspace} />
      ) : (
        workspace.doc && workspace.displayed && <EditorShell {...workspace} />
      )}
      <WorkspaceFeedback {...workspace} />
      <WorkspaceContextMenu {...workspace} />
      <ProjectDialog {...workspace} />
      <WorkspaceDialogs {...workspace} />
      <PresentationOverlay {...workspace} />
      <WebPreviewOverlay {...workspace} />
    </>
  );
}
