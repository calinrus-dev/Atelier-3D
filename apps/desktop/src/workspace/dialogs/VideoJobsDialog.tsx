import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { VideoJobsPanel } from "../../VideoJobsPanel";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Feedback } from "../useFeedback";
import type { WorkspaceVideo } from "../useWorkspaceVideo";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Feedback, "run"> &
  Pick<WorkspaceVideo, "exportVideo" | "runQueue">;

export function VideoJobsDialog(props: Input) {
  const { dialog, setDialog, run, exportVideo, runQueue } = props;
  return (
    <DialogBox
      title={uiText("Exportaciones pendientes")}
      description={uiText("Continuar trabajos guardados")}
      open={dialog === "video-jobs"}
      onClose={() => setDialog(null)}
    >
      <VideoJobsPanel
        onResume={(id) => {
          return run(uiText("Recuperando exportación…"), () =>
            exportVideo(true, id),
          );
        }}
        onRunQueue={(ids) =>
          run(uiText("Exportando cola…"), () => runQueue(ids))
        }
      />
    </DialogBox>
  );
}
