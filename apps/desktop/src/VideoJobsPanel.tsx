import { useEffect, useState } from "react";
import { invoke } from "./backend";
import type { VideoSpec } from "./video-export";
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
}: {
  onResume: (id: string) => void;
}) {
  const [jobs, setJobs] = useState<Pending[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const refresh = async () => setJobs(await invoke<Pending[]>("video_pending"));
  useEffect(() => {
    void refresh().catch((e) => setError(String(e)));
  }, []);
  return (
    <div className="video-jobs">
      <p>
        Los trabajos conservan la escena de exportación y sus fotogramas. Al
        continuar se usa ese estado guardado.
      </p>
      {jobs.map((job) => (
        <article key={job.id}>
          <strong>{job.name}</strong>
          <span>
            {job.spec.width} × {job.spec.height} · {job.spec.fps} FPS ·{" "}
            {job.spec.mp4 ? "MP4" : "PNG"}
          </span>
          <progress max={job.spec.frames} value={job.next} />
          <span>
            {job.next} de {job.spec.frames} fotogramas preparados
          </span>
          {job.error && (
            <details>
              <summary>Detalle del último intento</summary>
              <p>{job.error}</p>
            </details>
          )}
          <div className="row">
            <button
              disabled={busy || !job.resumable}
              onClick={() => onResume(job.id)}
            >
              Continuar exportación
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void invoke("video_discard", { id: job.id })
                  .then(refresh)
                  .catch((e) => setError(String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              Retirar trabajo
            </button>
          </div>
        </article>
      ))}
      {!jobs.length && <p>No hay exportaciones pendientes.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
