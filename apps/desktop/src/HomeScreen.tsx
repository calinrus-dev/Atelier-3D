import { t as uiText } from "../../../packages/i18n";
import { APP_VERSION } from "../../../packages/document/version";
import { useState } from "react";
import { CommandMenu } from "./CommandMenu";
import { Mark } from "../../../packages/ui/Icons";
import { roomTemplates, type RoomTemplate } from "./templates";
import type { Recent } from "./backend";

export function HomeScreen({
  recents,
  busy,
  native,
  onOpen,
  onNew,
  onImport,
  onPortable,
  onTemplate,
  onDemo,
  onCatalog,
  onSettings,
  onTutorial,
  onRename,
  onDuplicate,
  onDelete,
}: {
  recents: Recent[];
  busy: boolean;
  native: boolean;
  onOpen: (p: Recent) => void;
  onNew: () => void;
  onImport: () => void;
  onPortable: () => void;
  onTemplate: (t: RoomTemplate) => void;
  onDemo: () => void;
  onCatalog: () => void;
  onSettings: () => void;
  onTutorial: () => void;
  onRename: (p: Recent) => void;
  onDuplicate: (p: Recent) => void;
  onDelete: (p: Recent) => void;
}) {
  const [section, setSection] = useState<"projects" | "templates">("projects");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const filtered = recents
    .filter((p) =>
      p.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name, "es")
        : b.modified.localeCompare(a.modified),
    );
  return (
    <div className="home">
      <header className="home-header">
        <span className="brand">
          <span className="brand-symbol">
            <Mark />
          </span>
          {uiText("ATELIER")} <b>3D</b>
        </span>
        <nav className="home-navigation" aria-label={uiText("Inicio")}>
          <button
            aria-pressed={section === "projects"}
            onClick={() => setSection("projects")}
          >
            {uiText("Proyectos")}
          </button>
          <button
            aria-pressed={section === "templates"}
            onClick={() => setSection("templates")}
          >
            {uiText("Plantillas")}
          </button>
        </nav>
        <div className="home-utilities">
          <button onClick={onCatalog}>{uiText("Mis catálogos")}</button>
          <button onClick={onSettings}>{uiText("Configuración")}</button>
          <button onClick={onTutorial}>{uiText("Primeros pasos")}</button>
        </div>
      </header>
      <main>
        <div className="home-intro">
          <div>
            <h1>
              {section === "projects"
                ? uiText("Tus proyectos")
                : uiText("Plantillas")}
            </h1>
            <p>
              {section === "projects"
                ? uiText("Abre un proyecto o crea uno nuevo.")
                : uiText(
                    "Cada plantilla crea un proyecto independiente, con medidas y muebles editables.",
                  )}
            </p>
          </div>
          {section === "projects" && (
            <CommandMenu
              label={uiText("+ Nuevo proyecto")}
              title={uiText("Nuevo proyecto")}
              className="primary"
              closeOnAction
              disabled={busy}
            >
              <h3>{uiText("Crear proyecto")}</h3>
              <button onClick={onNew}>{uiText("Proyecto vacío")}</button>
              <button onClick={onImport}>
                {uiText("Importar una habitación GLB / glTF")}
              </button>
              <button onClick={() => setSection("templates")}>
                {uiText("Elegir una plantilla")}
              </button>
              {native && (
                <button onClick={onPortable}>
                  {uiText("Abrir proyecto portable…")}
                </button>
              )}
            </CommandMenu>
          )}
        </div>
        {section === "projects" ? (
          <>
            <div className="project-tools">
              <input
                aria-label={uiText("Buscar proyectos")}
                placeholder={uiText("Buscar proyectos…")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                aria-label={uiText("Ordenar proyectos")}
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="recent">{uiText("Más recientes")}</option>
                <option value="name">{uiText("Nombre A–Z")}</option>
              </select>
              {native && (
                <button onClick={onPortable} disabled={busy}>
                  {uiText("Abrir proyecto portable ↗")}
                </button>
              )}
            </div>
            <div className="project-grid">
              {!search && (
                <button className="new-project" onClick={onNew} disabled={busy}>
                  <span>+</span>
                  <h3>{uiText("Proyecto vacío")}</h3>
                  <p>{uiText("Empezar desde cero")}</p>
                </button>
              )}
              {filtered.map((p) => (
                <article
                  className="project-entry"
                  key={p.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    const trigger =
                      e.currentTarget.querySelector<HTMLButtonElement>(
                        "[data-menu-trigger]",
                      );
                    if (trigger?.getAttribute("aria-expanded") !== "true")
                      trigger?.click();
                  }}
                >
                  <button
                    className="project-card"
                    disabled={busy}
                    onClick={() => onOpen(p)}
                  >
                    {p.thumbnail ? (
                      <img src={p.thumbnail} alt="" />
                    ) : (
                      <div className="empty-thumb">
                        {uiText("Proyecto guardado")}
                      </div>
                    )}
                    <div>
                      <h3>{p.name}</h3>
                      <p>
                        {new Date(p.modified).toLocaleDateString("es-ES", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                  </button>
                  <CommandMenu
                    label="⋯"
                    title={uiText("Opciones de {0}", [p.name])}
                    className="project-options"
                    closeOnAction
                    disabled={busy}
                  >
                    <h3>{p.name}</h3>
                    <button onClick={() => onOpen(p)}>
                      {uiText("Abrir proyecto")}
                    </button>
                    <button onClick={() => onRename(p)}>
                      {uiText("Renombrar…")}
                    </button>
                    <button onClick={() => onDuplicate(p)}>
                      {uiText("Duplicar proyecto")}
                    </button>
                    <hr />
                    <button onClick={() => onDelete(p)}>
                      {uiText("Eliminar proyecto…")}
                    </button>
                  </CommandMenu>
                </article>
              ))}
            </div>
            {!filtered.length && (
              <p className="project-empty">
                {search
                  ? uiText("No hay proyectos con ese nombre.")
                  : uiText(
                      "Tus proyectos guardados aparecerán aquí. También puedes empezar desde Plantillas.",
                    )}
              </p>
            )}
          </>
        ) : (
          <>
            <section className="template-section">
              <div className="section-heading">
                <h2>{uiText("Estancias amuebladas")}</h2>
                <span>
                  {roomTemplates.length} {uiText("plantillas")}
                </span>
              </div>
              <div className="template-grid">
                {roomTemplates.map((t) => (
                  <button
                    className="template-card"
                    key={t.id}
                    disabled={busy}
                    onClick={() => onTemplate(t)}
                  >
                    <img src={`./templates/${t.id}.png`} alt="" />
                    <strong>{t.name}</strong>
                    <small>
                      {t.apartment
                        ? uiText("5 estancias conectadas")
                        : uiText("{0} × {1} m · {2} piezas", [
                            t.size[0],
                            t.size[1],
                            t.items.length,
                          ])}
                    </small>
                  </button>
                ))}
              </div>
            </section>
            <section className="template-examples">
              <h2>{uiText("Ejemplo con variantes")}</h2>
              <button
                className="template-example"
                disabled={busy}
                onClick={onDemo}
              >
                <img src="./demo/salon.png" alt="" />
                <span>
                  <strong>{uiText("Salón Serena")}</strong>
                  <small>
                    {uiText("Colores, materiales y alternativas de mobiliario")}
                  </small>
                </span>
                <span aria-hidden>↗</span>
              </button>
            </section>
          </>
        )}
      </main>
      <footer>
        {uiText("Atelier 3D ·")} {APP_VERSION}{" "}
        <span>
          {native
            ? uiText("Proyectos locales")
            : uiText("Vista de desarrollo web")}
        </span>
      </footer>
    </div>
  );
}
