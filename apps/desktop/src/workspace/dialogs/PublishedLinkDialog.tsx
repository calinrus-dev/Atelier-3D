import { DialogBox } from "../../EditorChrome";
import { PublishedLinkPanel } from "../../PublishedLinkPanel";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "doc">;

export function PublishedLinkDialog(props: Input) {
  const { dialog, setDialog, doc } = props;
  return (
    <DialogBox
      title="Enlace publicado y QR"
      description="Código QR generado localmente para una dirección HTTPS."
      open={dialog === "published-link"}
      onClose={() => setDialog(null)}
    >
      {doc && <PublishedLinkPanel doc={doc} />}
    </DialogBox>
  );
}
