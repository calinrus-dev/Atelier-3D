import { DialogBox } from "../../EditorChrome";
import { OutputGallery } from "../../OutputGallery";
import { invoke } from "../../backend";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { Feedback } from "../useFeedback";
import type { ExportSettings } from "../useExportSettings";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "page" | "doc"> &
  Pick<Feedback, "run"> &
  Pick<ExportSettings, "setPreview" | "setExternalPreview">;

export function OutputsDialog(props: Input) {
  const { dialog, setDialog, page, doc, run, setPreview, setExternalPreview } =
    props;
  return (
    <DialogBox
      title="Exportaciones"
      description="Archivos generados, con vista previa e historial por proyecto."
      open={dialog === "outputs"}
      onClose={() => setDialog(null)}
    >
      <OutputGallery
        projectId={page === "editor" ? doc?.id : undefined}
        onWeb={(id) => {
          void run("Abriendo publicación…", async () => {
            setPreview(await invoke("preview_web", { id }));
            setExternalPreview(false);
            setDialog(null);
          });
        }}
      />
    </DialogBox>
  );
}
