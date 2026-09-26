import { t as uiText } from "../../../packages/i18n";
import { useMemo, useState } from "react";
import type { CatalogItem } from "./catalog";
export function CatalogPanel({
  items,
  onInsert,
  busy,
}: {
  items: CatalogItem[];
  onInsert: (item: CatalogItem) => void;
  busy: boolean;
}) {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState("Todos"),
    [style, setStyle] = useState("Todos");
  const filtered = useMemo(
    () =>
      items.filter(
        (i) =>
          (category === "Todos" || i.category === category) &&
          (style === "Todos" || i.style === style) &&
          `${i.name} ${i.category} ${i.credits.map((c) => c.author).join(" ")}`
            .toLocaleLowerCase("es")
            .includes(query.toLocaleLowerCase("es")),
      ),
    [items, query, category, style],
  );
  return (
    <div className="catalog-browser">
      <div className="catalog-tools">
        <input
          autoFocus
          aria-label={uiText("Buscar muebles incluidos")}
          placeholder={uiText("Buscar muebles, lámparas, accesorios…")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label={uiText("Estilo de modelo")}
          value={style}
          onChange={(e) => setStyle(e.target.value)}
        >
          <option>{uiText("Todos")}</option>
          {[...new Set(items.map((i) => i.style))].map((style) => (
            <option key={style}>{style}</option>
          ))}
        </select>
        <span>
          {filtered.length} {uiText("modelos")}
        </span>
      </div>
      <div
        className="catalog-categories"
        aria-label={uiText("Categorías de muebles")}
      >
        {[uiText("Todos"), ...new Set(items.map((i) => i.category))].map(
          (c) => (
            <button
              key={c}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ),
        )}
      </div>
      <div className="catalog-grid">
        {filtered.map((item) => (
          <article className="catalog-card" key={item.id}>
            <button
              disabled={busy}
              onClick={() => onInsert(item)}
              aria-label={uiText("Colocar {0}", [item.name])}
            >
              <img
                loading="lazy"
                src={"./catalog/" + item.thumbnail}
                alt={item.name}
              />
              <div>
                <strong>{item.name}</strong>
                <span>
                  {item.dimensions
                    .map((v) => `${+(v * 100).toFixed(1)}`)
                    .join(" × ")}{" "}
                  cm
                </span>
                <small>
                  {uiText("Ancho × alto × fondo ·")} {item.style.toLowerCase()}
                </small>
              </div>
            </button>
            <details>
              <summary>{uiText("Autor y medidas")}</summary>
              <p>
                {item.scaleBasis === "reference"
                  ? uiText(
                      "Medidas de referencia ajustables. Modelo esquemático, sin ficha de fabricante.",
                    )
                  : uiText(
                      "Medidas del GLB de origen; no verificadas contra un producto comercial.",
                    )}
              </p>
              {item.credits.map((c) => (
                <p key={c.url}>
                  <a href={c.url} target="_blank" rel="noreferrer">
                    {c.author}
                  </a>{" "}
                  · {c.license}
                </p>
              ))}
            </details>
          </article>
        ))}
      </div>
      {!filtered.length && <p>{uiText("No hay modelos con esos filtros.")}</p>}
      <footer className="catalog-sources">
        {uiText("Fuentes adicionales:")}{" "}
        <a
          href="https://polyhaven.com/models/furniture"
          target="_blank"
          rel="noreferrer"
        >
          {uiText("Poly Haven")}
        </a>{" "}
        ·{" "}
        <a href="https://ambientcg.com" target="_blank" rel="noreferrer">
          {uiText("ambientCG")}
        </a>{" "}
        {uiText("· Los modelos incluidos están disponibles sin conexión.")}
      </footer>
    </div>
  );
}
