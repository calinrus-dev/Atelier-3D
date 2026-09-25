import { useState } from "react";
import type {
  CatalogCollection,
  LibraryAsset,
} from "../../../packages/document";
import type { CatalogItem } from "./catalog";
export function CatalogManager({
  items,
  library,
  global,
  local,
  onGlobal,
  onLocal,
  onInsert,
}: {
  items: CatalogItem[];
  library: LibraryAsset[];
  global: CatalogCollection[];
  local?: CatalogCollection[];
  onGlobal: (c: CatalogCollection[]) => Promise<void>;
  onLocal?: (c: CatalogCollection[]) => void;
  onInsert?: (key: string) => void;
}) {
  const [source, setSource] = useState("included"),
    [query, setQuery] = useState(""),
    [chosen, setChosen] = useState(new Set<string>()),
    [name, setName] = useState("Mi catálogo"),
    [error, setError] = useState("");
  const collections = [
    ...global.map((c) => ({ ...c, scope: "Personal" })),
    ...(local ?? []).map((c) => ({ ...c, scope: "Proyecto" })),
  ];
  const collection = collections.find((c) => c.id === source);
  const all = [
    ...items.map((i) => ({
      key: `builtin:${i.id}`,
      name: i.name,
      image: "./catalog/" + i.thumbnail,
      detail: i.category,
    })),
    ...library.map((a) => ({
      key: `library:${a.id}`,
      name: a.name,
      image: a.thumbnail,
      detail:
        a.scope.kind === "single-project"
          ? "Recurso de proyecto"
          : "Recurso reutilizable",
    })),
  ];
  const filtered = all.filter(
    (a) =>
      (source === "included"
        ? a.key.startsWith("builtin:")
        : source === "resources"
          ? a.key.startsWith("library:")
          : collection?.items.includes(a.key)) &&
      a.name.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es")),
  );
  const create = async (project: boolean) => {
    if (!name.trim() || !chosen.size) return;
    const c = {
      id: crypto.randomUUID(),
      name: name.trim(),
      items: [...chosen],
    };
    try {
      if (project) onLocal?.([...(local ?? []), c]);
      else await onGlobal([...global, c]);
      setSource(c.id);
      setChosen(new Set());
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <div className="catalog-manager">
      <div className="row">
        <label>
          Origen
          <select
            aria-label="Origen del catálogo"
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setChosen(new Set());
            }}
          >
            <option value="included">Muebles incluidos · 56</option>
            <option value="resources">Recursos guardados</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.scope} · {c.name}
              </option>
            ))}
          </select>
        </label>
        <input
          aria-label="Buscar en catálogos"
          placeholder="Buscar pieza…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button onClick={() => setChosen(new Set(filtered.map((i) => i.key)))}>
          Seleccionar todos
        </button>
        <button onClick={() => setChosen(new Set())}>Limpiar selección</button>
      </div>
      <p className="field-help">
        Los catálogos personales se reutilizan entre proyectos. Los del proyecto
        guardan su propia selección de piezas. Añadir al catálogo no coloca los
        muebles en la estancia.
      </p>
      <div className="collection-grid">
        {filtered.map((a) => (
          <article key={a.key}>
            <label>
              <input
                type="checkbox"
                aria-label={`Incluir ${a.name}`}
                checked={chosen.has(a.key)}
                onChange={(e) =>
                  setChosen((current) => {
                    const s = new Set(current);
                    if (e.target.checked) s.add(a.key);
                    else s.delete(a.key);
                    return s;
                  })
                }
              />
              <img loading="lazy" src={a.image} alt="" />
              <strong>{a.name}</strong>
              <small>{a.detail}</small>
            </label>
            {onInsert && (
              <button onClick={() => onInsert(a.key)}>Usar esta pieza</button>
            )}
          </article>
        ))}
      </div>
      <div className="collection-actions">
        <span>{chosen.size} piezas elegidas</span>
        <input
          aria-label="Nombre del catálogo"
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          disabled={!chosen.size || !name.trim()}
          onClick={() => void create(false)}
        >
          Crear catálogo personal
        </button>
        {onLocal && (
          <button
            disabled={!chosen.size || !name.trim()}
            onClick={() => void create(true)}
          >
            Copiar al proyecto
          </button>
        )}
        {collection && (
          <>
            <button
              disabled={!chosen.size}
              onClick={() => {
                const next = {
                  ...collection,
                  items: [...chosen],
                  name: name.trim() || collection.name,
                };
                if (collection.scope === "Personal")
                  void onGlobal(
                    global.map((c) => (c.id === next.id ? next : c)),
                  ).catch((e) => setError(String(e)));
                else
                  onLocal?.(
                    (local ?? []).map((c) => (c.id === next.id ? next : c)),
                  );
              }}
            >
              Actualizar catálogo
            </button>
            <button
              onClick={() => {
                if (collection.scope === "Personal")
                  void onGlobal(
                    global.filter((c) => c.id !== collection.id),
                  ).catch((e) => setError(String(e)));
                else
                  onLocal?.(
                    (local ?? []).filter((c) => c.id !== collection.id),
                  );
                setSource("included");
              }}
            >
              Eliminar catálogo
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
