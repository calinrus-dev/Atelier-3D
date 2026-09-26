import { stopVideoExport, useVideoJob } from "./useVideoExport";

export function VideoProgress() {
  const job = useVideoJob();
  if (!job.active) return null;
  return (
    <div className="video-progress" aria-busy="true">
      <progress
        max={job.frames}
        value={job.frame}
        aria-label="Fotogramas preparados"
      />
      <span>
        {job.frame} / {job.frames} ·{" "}
        {job.stop ? "Finalizando la operación actual…" : job.phase}
      </span>
      <button
        disabled={!!job.stop || !job.canPause}
        onClick={() => stopVideoExport("pause")}
      >
        Pausar y conservar
      </button>
      <button disabled={!!job.stop} onClick={() => stopVideoExport("cancel")}>
        Cancelar exportación
      </button>
    </div>
  );
}
