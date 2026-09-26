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
          ATELIER <b>3D</b>
        </span>
        <nav className="home-navigation" aria-label="Inicio">
          <button
            aria-pressed={section === "projects"}
            onClick={() => setSection("projects")}
          >
            Proyectos
          </button>
          <button
            aria-pressed={section === "templates"}
            onClick={() => setSection("templates")}
          >
            Plantillas
          </button>
        </nav>
        <div className="home-utilities">
          <button onClick={onCatalog}>Mis catálogos</button>
          <button onClick={onSettings}>Configuración</button>
          <button onClick={onTutorial}>Primeros pasos</button>
        </div>
      </header>
      <main>
        <div className="home-intro">
          <div>
            <h1>{section === "projects" ? "Tus proyectos" : "Plantillas"}</h1>
            <p>
              {section === "projects"
                ? "Abre un proyecto o crea uno nuevo."
                : "Cada plantilla crea un proyecto independiente, con medidas y muebles editables."}
            </p>
          </div>
          {section === "projects" && (
            <CommandMenu
              label="+ Nuevo proyecto"
              title="Nuevo proyecto"
              className="primary"
              closeOnAction
              disabled={busy}
            >
              <h3>Crear proyecto</h3>
              <button onClick={onNew}>Proyecto vacío</button>
              <button onClick={onImport}>
                Importar una habitación GLB / glTF
              </button>
              <button onClick={() => setSection("templates")}>
                Elegir una plantilla
              </button>
              {native && (
                <button onClick={onPortable}>Abrir proyecto portable…</button>
              )}
            </CommandMenu>
          )}
        </div>
        {section === "projects" ? (
          <>
            <div className="project-tools">
              <input
                aria-label="Buscar proyectos"
                placeholder="Buscar proyectos…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                aria-label="Ordenar proyectos"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="recent">Más recientes</option>
                <option value="name">Nombre A–Z</option>
              </select>
              {native && (
                <button onClick={onPortable} disabled={busy}>
                  Abrir proyecto portable ↗
                </button>
              )}
            </div>
            <div className="project-grid">
              {!search && (
                <button className="new-project" onClick={onNew} disabled={busy}>
                  <span>+</span>
                  <h3>Proyecto vacío</h3>
                  <p>Empezar desde cero</p>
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
                      <div className="empty-thumb">Proyecto guardado</div>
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
                    title={`Opciones de ${p.name}`}
                    className="project-options"
                    closeOnAction
                    disabled={busy}
                  >
                    <h3>{p.name}</h3>
                    <button onClick={() => onOpen(p)}>Abrir proyecto</button>
                    <button onClick={() => onRename(p)}>Renombrar…</button>
                    <button onClick={() => onDuplicate(p)}>
                      Duplicar proyecto
                    </button>
                    <hr />
                    <button onClick={() => onDelete(p)}>
                      Eliminar proyecto…
                    </button>
                  </CommandMenu>
                </article>
              ))}
            </div>
            {!filtered.length && (
              <p className="project-empty">
                {search
                  ? "No hay proyectos con ese nombre."
                  : "Tus proyectos guardados aparecerán aquí. También puedes empezar desde Plantillas."}
              </p>
            )}
          </>
        ) : (
          <>
            <section className="template-section">
              <div className="section-heading">
                <h2>Estancias amuebladas</h2>
                <span>{roomTemplates.length} plantillas</span>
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
                        ? "5 estancias conectadas"
                        : `${t.size[0]} × ${t.size[1]} m · ${t.items.length} piezas`}
                    </small>
                  </button>
                ))}
              </div>
            </section>
            <section className="template-examples">
              <h2>Ejemplo con variantes</h2>
              <button
                className="template-example"
                disabled={busy}
                onClick={onDemo}
              >
                <img src="./demo/salon.png" alt="" />
                <span>
                  <strong>Salón Serena</strong>
                  <small>
                    Colores, materiales y alternativas de mobiliario
                  </small>
                </span>
                <span aria-hidden>↗</span>
              </button>
            </section>
          </>
        )}
      </main>
      <footer>
        Atelier 3D · 0.9.5{" "}
        <span>{native ? "Proyectos locales" : "Vista de desarrollo web"}</span>
      </footer>
    </div>
  );
}
