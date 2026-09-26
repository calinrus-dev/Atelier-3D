import { t as uiText } from "../../../packages/i18n";
import { useEffect, useState } from "react";
import { invoke } from "./backend";
import type { VideoSpec } from "./video-export";
import { useVideoJob, useVideoQueue, stopVideoQueue } from "./useVideoExport";
import { VideoProgress } from "./VideoProgress";
type Pending = {
  id: string;
  name: string;
  projectId: string;
  next: number;
  spec: VideoSpec;
  resumable: boolean;
  error: string;
};
export function VideoJobsPanel({
  onResume,
  onRunQueue,
}: {
  onResume: (id: string) => Promise<void>;
  onRunQueue: (ids: string[]) => Promise<void>;
}) {
  const activeId = useVideoJob((s) => s.id),
    active = useVideoJob((s) => s.active),
    queue = useVideoQueue();
  const [jobs, setJobs] = useState<Pending[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const refresh = async () => setJobs(await invoke<Pending[]>("video_pending"));
  useEffect(() => {
    void refresh().catch((e) => setError(String(e)));
  }, [activeId]);
  const action = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const reorder = async (index: number, delta: number) => {
    const next = [...jobs];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    await invoke("video_queue_order", { ids: next.map((j) => j.id) });
    setJobs(next);
  };
  return (
    <div className="video-jobs">
      <p>
        {uiText(
          "Los trabajos conservan la escena de exportación y sus fotogramas. Al continuar se usa ese estado guardado.",
        )}
      </p>
      <div className="row">
        <button
          disabled={
            busy || active || queue.active || !jobs.some((j) => j.resumable)
          }
          onClick={() =>
            void action(() =>
              onRunQueue(jobs.filter((j) => j.resumable).map((j) => j.id)),
            )
          }
        >
          {uiText("Exportar cola en orden")}
        </button>
        {queue.active && (
          <>
            <span>
              {queue.completed} {uiText("de")} {queue.total}{" "}
              {uiText("trabajos")}
            </span>
            <button onClick={stopVideoQueue}>{uiText("Pausar cola")}</button>
          </>
        )}
        <button disabled={busy || active} onClick={() => void action(refresh)}>
          {uiText("Actualizar")}
        </button>
      </div>
      <VideoProgress />
      {jobs.map((job, index) => (
        <article key={job.id}>
          <strong>{job.name}</strong>
          <span>
            {job.spec.width} × {job.spec.height} · {job.spec.fps}{" "}
            {uiText("FPS ·")} {job.spec.mp4 ? "MP4" : "PNG"}
          </span>
          <progress max={job.spec.frames} value={job.next} />
          <span>
            {job.next} {uiText("de")} {job.spec.frames}{" "}
            {uiText("fotogramas preparados")}
          </span>
          {job.error && (
            <details>
              <summary>{uiText("Detalle del último intento")}</summary>
              <p>{job.error}</p>
            </details>
          )}
          <div className="row">
            <button
              aria-label={uiText("Subir {0}", [job.name])}
              disabled={busy || active || index === 0}
              onClick={() => void action(() => reorder(index, -1))}
            >
              ↑
            </button>
            <button
              aria-label={uiText("Bajar {0}", [job.name])}
              disabled={busy || active || index === jobs.length - 1}
              onClick={() => void action(() => reorder(index, 1))}
            >
              ↓
            </button>
            <button
              disabled={busy || active || !job.resumable}
              onClick={() => void action(() => onResume(job.id))}
            >
              {uiText("Continuar exportación")}
            </button>
            <button
              disabled={busy || active}
              onClick={() => {
                setBusy(true);
                void invoke("video_discard", { id: job.id })
                  .then(refresh)
                  .catch((e) => setError(String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {uiText("Retirar trabajo")}
            </button>
          </div>
        </article>
      ))}
      {!jobs.length && <p>{uiText("No hay exportaciones pendientes.")}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
