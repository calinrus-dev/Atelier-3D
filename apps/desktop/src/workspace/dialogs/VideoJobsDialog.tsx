import { DialogBox } from "../../EditorChrome";
import { VideoJobsPanel } from "../../VideoJobsPanel";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Feedback } from "../useFeedback";
import type { WorkspaceVideo } from "../useWorkspaceVideo";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Feedback, "run"> &
  Pick<WorkspaceVideo, "exportVideo">;

export function VideoJobsDialog(props: Input) {
  const { dialog, setDialog, run, exportVideo } = props;
  return (
    <DialogBox
      title="Exportaciones pendientes"
      description="Continuar trabajos guardados"
      open={dialog === "video-jobs"}
      onClose={() => setDialog(null)}
    >
      <VideoJobsPanel
        onResume={(id) => {
          setDialog("export");
          void run("Recuperando exportación…", () => exportVideo(true, id));
        }}
      />
    </DialogBox>
  );
}
