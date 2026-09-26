import { useEffect, useState, useRef } from "react";
import { invoke, native } from "./backend";
export interface OutputEntry {
  id: string;
  projectId: string;
  name: string;
  kind: "mp4" | "png" | "glb" | "web" | "frames" | "pdf";
  path: string;
  created: string | number;
  room: string;
  exportId: string;
}
export function OutputGallery({
  projectId,
  onWeb,
}: {
  projectId?: string;
  onWeb: (id: string) => void;
}) {
  const [entries, setEntries] = useState<OutputEntry[]>([]),
    [filter, setFilter] = useState("all"),
    [room, setRoom] = useState("all"),
    [error, setError] = useState(""),
    [media, setMedia] = useState<{ entry: OutputEntry; url: string } | null>(
      null,
    ),
    [removing, setRemoving] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState<
    (OutputEntry & { archiveId: string })[]
  >([]);
  const refreshDeleted = async () =>
    setDeleted(
      (
        await invoke<(OutputEntry & { archiveId: string })[]>("output_deleted")
      ).filter((e) => !projectId || e.projectId === projectId),
    );
  const refresh = async () =>
    setEntries(
      (await invoke<OutputEntry[]>("output_list")).filter(
        (e) => !projectId || e.projectId === projectId,
      ),
    );
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const keepPreview = useRef(false);
  useEffect(() => {
    if (native) void run(refresh);
    return () => {
      if (native && !keepPreview.current) void invoke("preview_stop");
    };
  }, [projectId]);
  if (!native)
    return (
      <p>
        El historial de archivos está disponible en la aplicación de escritorio.
      </p>
    );
  return (
    <div className="output-gallery">
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) void run(refreshDeleted);
        }}
      >
        <summary>Papelera de exportaciones</summary>
        {deleted.length ? (
          deleted.map((item) => (
            <div className="row" key={item.archiveId}>
              <span>
                {item.name} · {item.kind.toUpperCase()}
              </span>
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await invoke("output_restore", {
                      archiveId: item.archiveId,
                    });
                    await refresh();
                    await refreshDeleted();
                  })
                }
              >
                Recuperar
              </button>
            </div>
          ))
        ) : (
          <p>No hay exportaciones recuperables.</p>
        )}
      </details>
      <div className="row">
        <label>
          Formato
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Todos</option>
            {["mp4", "png", "glb", "web", "frames", "pdf"].map((k) => (
              <option key={k} value={k}>
                {k.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label>
          Estancia
          <select value={room} onChange={(e) => setRoom(e.target.value)}>
            <option value="all">Todas</option>
            {[...new Set(entries.map((e) => e.room))].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <button onClick={() => void invoke("reveal_exports")}>
          Abrir carpeta
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {media && (
        <div className="output-media">
          {media.entry.kind === "mp4" ? (
            <video controls autoPlay src={media.url} />
          ) : media.entry.kind === "pdf" ? (
            <iframe
              title={media.entry.name}
              src={media.url}
              className="output-pdf"
            />
          ) : (
            <img src={media.url} alt={media.entry.name} />
          )}
          <button
            onClick={() => {
              setMedia(null);
              void invoke("preview_stop");
            }}
          >
            Cerrar vista previa
          </button>
        </div>
      )}
      <div className="output-list">
        {entries
          .filter(
            (e) =>
              (filter === "all" || e.kind === filter) &&
              (room === "all" || e.room === room),
          )
          .map((e) => (
            <article key={e.id}>
              <span className="format-badge">{e.kind.toUpperCase()}</span>
              <div className="output-info">
                <input
                  key={e.name}
                  defaultValue={e.name}
                  aria-label={`Renombrar ${e.name}`}
                  maxLength={100}
                  onKeyDown={(v) => {
                    if (v.key === "Enter") v.currentTarget.blur();
                  }}
                  onBlur={(v) => {
                    if (v.target.value.trim() && v.target.value !== e.name)
                      void run(async () => {
                        await invoke("output_rename", {
                          id: e.id,
                          name: v.target.value.trim(),
                        });
                        await refresh();
                      });
                  }}
                />
                <small>
                  {e.room} · {new Date(e.created).toLocaleString("es")}
                </small>
              </div>
              <div className="row">
                {["mp4", "png", "web", "pdf"].includes(e.kind) && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        if (e.kind === "web") {
                          keepPreview.current = true;
                          onWeb(e.exportId);
                          return;
                        }
                        setMedia({
                          entry: e,
                          url: await invoke("output_preview", { id: e.id }),
                        });
                      })
                    }
                  >
                    Ver
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await invoke("output_copy", { id: e.id });
                    })
                  }
                >
                  Guardar copia…
                </button>
                <button
                  disabled={busy}
                  onClick={() => setRemoving(removing === e.id ? null : e.id)}
                >
                  Eliminar
                </button>
              </div>
              {removing === e.id && (
                <div className="delete-output">
                  <span>
                    La exportación se moverá a la papelera y podrás recuperarla.
                  </span>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        if (media?.entry.id === e.id) {
                          setMedia(null);
                          await invoke("preview_stop");
                        }
                        await invoke("output_delete", { id: e.id });
                        setRemoving(null);
                        await refresh();
                        await refreshDeleted();
                      })
                    }
                  >
                    Mover a la papelera
                  </button>
                  <button onClick={() => setRemoving(null)}>Cancelar</button>
                </div>
              )}
            </article>
          ))}
      </div>
      {!entries.length && (
        <p>
          Las nuevas imágenes, vídeos, piezas GLB y publicaciones aparecerán
          aquí al exportar.
        </p>
      )}
      <small>
        Guardar copia crea un archivo para enviar por el medio que elijas; las
        publicaciones y secuencias se empaquetan en ZIP.
      </small>
    </div>
  );
}
