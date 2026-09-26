import { useVideoExport } from "../useVideoExport";
import { cache } from "./scene-cache";
import type { EditorSession } from "./useEditorSession";
import type { ExportSettings } from "./useExportSettings";
import type { Feedback } from "./useFeedback";

type Input = Pick<EditorSession, "doc" | "cameraRef"> &
  Pick<
    ExportSettings,
    | "resolution"
    | "fps"
    | "videoSeconds"
    | "videoQuality"
    | "videoSource"
    | "orbitDegrees"
    | "transparent"
    | "setOutput"
  > &
  Pick<Feedback, "setNotice" | "setBusy">;

export function useWorkspaceVideo(props: Input) {
  const {
    doc,
    cameraRef,
    resolution,
    fps,
    videoSeconds,
    videoQuality,
    videoSource,
    orbitDegrees,
    transparent,
    setOutput,
    setNotice,
    setBusy,
  } = props;
  const { videoActive, exportVideo, enqueueVideo, runQueue } = useVideoExport({
    doc,
    getCamera: () => cameraRef.current,
    cache,
    settings: {
      resolution,
      fps,
      seconds: videoSeconds,
      quality: videoQuality,
      source: videoSource,
      orbitDegrees,
      transparent,
    },
    onOutput: setOutput,
    onNotice: setNotice,
    onPhase: setBusy,
  });
  return { videoActive, exportVideo, enqueueVideo, runQueue };
}
export type WorkspaceVideo = ReturnType<typeof useWorkspaceVideo>;
