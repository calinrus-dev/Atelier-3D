import { useState } from "react";
import type { LibraryAsset } from "../../../packages/document";
import {
  makeResourcePack,
  unpackResources,
} from "../../../packages/document/resource-pack";
import { invoke, native, saveLibrary } from "./backend";
export function ResourcePacks({
  library,
  onRefresh,
}: {
  library: LibraryAsset[];
  onRefresh: () => Promise<void>;
}) {
  const [chosen, setChosen] = useState(new Set<string>()),
    [pending, setPending] = useState<LibraryAsset[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await f();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  if (!native)
    return (
      <p>
        Los paquetes portables de recursos se gestionan desde la aplicación de
        escritorio.
      </p>
    );
  return (
    <div className="resource-packs">
      <button
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const data = await invoke("resource_pack_open");
            if (data) setPending(unpackResources(data));
          })
        }
      >
        Abrir paquete .atelierpack…
      </button>
      {pending.length > 0 && (
        <section>
          <h3>Recursos del paquete</h3>
          <ul>
            {pending.map((a) => (
              <li key={a.id}>
                {a.name} · {a.nodes.length} nodos
              </li>
            ))}
          </ul>
          <div className="row">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  let saved = 0;
                  try {
                    for (const item of pending) {
                      await saveLibrary(item);
                      saved++;
                    }
                    setPending([]);
                    setMessage(
                      `${saved} recursos añadidos a tu biblioteca personal.`,
                    );
                  } finally {
                    if (saved) {
                      setPending((p) => p.slice(saved));
                      await onRefresh();
                    }
                  }
                })
              }
            >
              Añadir {pending.length} recursos
            </button>
            <button disabled={busy} onClick={() => setPending([])}>
              Descartar
            </button>
          </div>
        </section>
      )}
      <h3>Crear paquete de mi biblioteca</h3>
      <p className="field-help">
        Incluye los modelos, materiales y créditos. Los recursos se importan
        como copias nuevas en el otro equipo.
      </p>
      <div className="pack-list">
        {library.map((a) => (
          <label key={a.id} className="check">
            <input
              type="checkbox"
              checked={chosen.has(a.id)}
              disabled={busy}
              onChange={(e) =>
                setChosen((ids) => {
                  const next = new Set(ids);
                  if (e.target.checked) next.add(a.id);
                  else next.delete(a.id);
                  return next;
                })
              }
            />
            {a.name}
          </label>
        ))}
      </div>
      {!library.length && (
        <p>
          Guarda una pieza o un conjunto en tu biblioteca para crear un paquete.
        </p>
      )}
      <button
        disabled={busy || !chosen.size || chosen.size > 100}
        onClick={() =>
          void run(async () => {
            const document = makeResourcePack(
                library.filter((a) => chosen.has(a.id)),
                "Recursos Atelier",
              ),
              path = await invoke<string | null>("resource_pack_save", {
                document,
              });
            if (path) setMessage(`Paquete guardado: ${path}`);
          })
        }
      >
        {busy ? "Procesando…" : `Guardar paquete · ${chosen.size} recursos`}
      </button>
      <p role="status">{message}</p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
