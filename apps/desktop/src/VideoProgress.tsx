import { t as uiText } from "../../../packages/i18n";
import { stopVideoExport, useVideoJob } from "./useVideoExport";

export function VideoProgress() {
  const job = useVideoJob();
  if (!job.active) return null;
  return (
    <div className="video-progress" aria-busy="true">
      <progress
        max={job.frames}
        value={job.frame}
        aria-label={uiText("Fotogramas preparados")}
      />
      <span>
        {job.frame} / {job.frames} ·{" "}
        {job.stop ? uiText("Finalizando la operación actual…") : job.phase}
      </span>
      <button
        disabled={!!job.stop || !job.canPause}
        onClick={() => stopVideoExport("pause")}
      >
        {uiText("Pausar y conservar")}
      </button>
      <button disabled={!!job.stop} onClick={() => stopVideoExport("cancel")}>
        {uiText("Cancelar exportación")}
      </button>
    </div>
  );
}
