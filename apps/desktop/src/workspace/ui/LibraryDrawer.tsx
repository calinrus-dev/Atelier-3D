import { t as uiText } from "../../../../../packages/i18n";
import { descendants, libraryVisible } from "../../../../../packages/document";
import { saveLibrary } from "../../backend";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Catalogs } from "../useCatalogs";
import type { EditorSession } from "../useEditorSession";
import type { Feedback } from "../useFeedback";
import type { LibraryCommands } from "../useLibraryCommands";
import type { ProjectCommands } from "../useProjectCommands";

type Input = Pick<
  WorkspaceLayout,
  | "drawer"
  | "focus"
  | "resourceTab"
  | "setResourceTab"
  | "stripRef"
  | "setDialog"
> &
  Pick<Catalogs, "search" | "setSearch" | "setLibName" | "library"> &
  Pick<EditorSession, "doc" | "state"> &
  Pick<Feedback, "run"> &
  Pick<LibraryCommands, "insert"> &
  Pick<ProjectCommands, "refresh">;

export function LibraryDrawer(props: Input) {
  const {
    drawer,
    focus,
    resourceTab,
    setResourceTab,
    stripRef,
    setDialog,
    search,
    setSearch,
    setLibName,
    library,
    doc,
    state,
    run,
    insert,
    refresh,
  } = props;
  if (!doc) return null;
  return (
    <>
      {drawer && !focus && (
        <section className="library-drawer">
          <div className="section-heading">
            <div className="row">
              <button
                aria-pressed={resourceTab === "library"}
                onClick={() => setResourceTab("library")}
              >
                {uiText("Biblioteca")}
              </button>
              <button
                aria-pressed={resourceTab === "scene"}
                onClick={() => setResourceTab("scene")}
              >
                {uiText("Recursos de esta escena")}
              </button>
              <span>{uiText("Recursos disponibles en este proyecto")}</span>
            </div>
            <input
              placeholder={uiText("Buscar recursos…")}
              aria-label={uiText("Buscar recursos")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div
            className="asset-strip"
            ref={stripRef}
            tabIndex={0}
            aria-label={uiText("Recursos desplazables")}
          >
            {resourceTab === "scene" &&
              doc.nodes
                .filter(
                  (n) =>
                    doc.nodes.some((c) => c.parentId === n.id) &&
                    n.name.toLowerCase().includes(search.toLowerCase()),
                )
                .map((n) => (
                  <article key={n.id} className="scene-resource">
                    <button
                      onClick={() => {
                        state.select(n.id);
                        setLibName(n.name);
                      }}
                    >
                      {n.name}
                    </button>
                    <small>
                      {descendants(doc.nodes, n.id).size - 1}{" "}
                      {uiText("elementos de jerarquía")}
                    </small>
                    <button
                      onClick={() => {
                        state.select(n.id);
                        setLibName(n.name);
                        setDialog("library");
                      }}
                    >
                      {uiText("Confirmar como modelo ↗")}
                    </button>
                  </article>
                ))}
            {resourceTab === "library" && (
              <>
                {library
                  .filter(
                    (a) =>
                      libraryVisible(a.scope, doc.id) &&
                      `${a.name} ${a.category} ${a.tags.join(" ")}`
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                  )
                  .map((a) => (
                    <article key={a.id} className="asset-card">
                      <button
                        onClick={() =>
                          void run(uiText("Preparando recurso…"), () =>
                            insert(a),
                          )
                        }
                        title={uiText("Insertar una instancia")}
                      >
                        <img src={a.thumbnail} alt={a.name} />
                        <span>{a.name}</span>
                        <small>
                          {a.category} ·{" "}
                          {a.scope.kind === "all-projects"
                            ? uiText("Todos los proyectos")
                            : a.scope.kind === "single-project"
                              ? uiText("Este proyecto")
                              : uiText("Varios proyectos")}
                        </small>
                      </button>
                      <button
                        className="favorite"
                        aria-label={uiText("Favorito {0}", [a.name])}
                        aria-pressed={a.favorite}
                        onClick={() =>
                          void run(
                            uiText("Actualizando biblioteca…"),
                            async () => {
                              await saveLibrary({
                                ...a,
                                favorite: !a.favorite,
                              });
                              await refresh();
                            },
                          )
                        }
                      >
                        {a.favorite ? "★" : "☆"}
                      </button>
                    </article>
                  ))}
                {!library.filter((a) => libraryVisible(a.scope, doc.id))
                  .length && (
                  <div className="library-empty">
                    <h3>{uiText("Tu biblioteca empieza en esta escena.")}</h3>
                    <p>
                      {uiText(
                        "Selecciona un grupo y pulsa «Guardar recurso». Sus originales se comparten sin duplicarlos.",
                      )}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}
    </>
  );
}
