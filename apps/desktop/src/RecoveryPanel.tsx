import { t as uiText } from "../../../packages/i18n";
import { useEffect, useState } from "react";
import { invoke, native } from "./backend";
import { validateProject, type Project } from "../../../packages/document";
type Entry = {
  id: string;
  key: string;
  name: string;
  modified: string;
  time: number;
};
export function RecoveryPanel({ onOpen }: { onOpen: (doc: Project) => void }) {
  const [entries, setEntries] = useState<Entry[]>([]),
    [notices, setNotices] = useState<
      { kind: string; name: string; message: string }[]
    >([]),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (native) {
      void invoke<Entry[]>("recovery_list")
        .then(setEntries)
        .catch((e) => setError(String(e)));
      void invoke<typeof notices>("recovery_notices")
        .then(setNotices)
        .catch((e) => setError(String(e)));
    }
  }, []);
  if (!native)
    return (
      <p>
        {uiText(
          "Las copias de recuperación están disponibles en la aplicación de escritorio.",
        )}
      </p>
    );
  return (
    <div className="recovery-panel">
      <div className="row">
        <button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError("");
            void invoke("recovery_reindex")
              .then(async () => {
                setNotices(await invoke("recovery_notices"));
                setEntries(await invoke("recovery_list"));
              })
              .catch((e) => setError(String(e)))
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Comprobando…" : uiText("Comprobar y reconstruir índice")}
        </button>
      </div>
      {notices.map((notice, i) => (
        <article className="recovery-item" key={i}>
          <div>
            <strong>{notice.name}</strong>
            <p>{notice.message}</p>
          </div>
        </article>
      ))}
      <p>
        {uiText(
          "El autoguardado conserva hasta diez puntos de recuperación por proyecto, separados al menos cinco minutos, y la copia del último guardado. Recuperar abre un proyecto nuevo y conserva el original.",
        )}
      </p>
      <label>
        {uiText("Buscar proyecto")}
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      {entries
        .filter((e) =>
          e.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
        )
        .map((e) => (
          <article className="recovery-item" key={e.id + e.key}>
            <div>
              <strong>{e.name}</strong>
              <small>
                {e.key === "backup"
                  ? uiText("Último guardado anterior")
                  : new Date(e.time * 1000).toLocaleString()}
              </small>
            </div>
            <button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void invoke("recovery_restore", { id: e.id, key: e.key })
                  .then((d) => onOpen(validateProject(d)))
                  .catch((e) => setError(String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {uiText("Recuperar como copia")}
            </button>
          </article>
        ))}
      {entries.length === 0 && (
        <p>{uiText("Todavía no hay copias. Se crean al guardar proyectos.")}</p>
      )}
    </div>
  );
}
