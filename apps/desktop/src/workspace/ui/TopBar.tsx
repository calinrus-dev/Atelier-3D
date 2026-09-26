import { useEditor } from "../../store";
import { Mark } from "../../../../../packages/ui/Icons";
import { shortcutLabel } from "../../../../../packages/viewer-runtime/shortcuts";
import { native, invoke } from "../../backend";
import type { Feedback } from "../useFeedback";
import type { EditorSession } from "../useEditorSession";
import type { ProjectCommands } from "../useProjectCommands";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { NavigationState } from "../useNavigationState";
import type { Presentation } from "../usePresentation";
import type { ExportSettings } from "../useExportSettings";

type Input = Pick<Feedback, "run" | "busy"> &
  Pick<
    EditorSession,
    "dirty" | "setCameraDirty" | "setPage" | "doc" | "state"
  > &
  Pick<ProjectCommands, "save" | "refresh"> &
  Pick<
    WorkspaceLayout,
    | "setDialog"
    | "drawer"
    | "focus"
    | "setFocus"
    | "setDrawer"
    | "setResourceTab"
  > &
  Pick<NavigationState, "shortcuts"> &
  Pick<Presentation, "showPresentation"> &
  Pick<ExportSettings, "setEncoder">;

export function TopBar(props: Input) {
  const {
    run,
    busy,
    dirty,
    setCameraDirty,
    setPage,
    doc,
    state,
    save,
    refresh,
    setDialog,
    drawer,
    focus,
    setFocus,
    setDrawer,
    setResourceTab,
    shortcuts,
    showPresentation,
    setEncoder,
  } = props;
  if (!doc) return null;
  return (
    <header className="topbar">
      <button
        className="brand compact"
        title="Volver a tus proyectos"
        aria-label="Volver a tus proyectos"
        onClick={() =>
          void run("Guardando…", async () => {
            if (dirty) await save();
            useEditor.setState({
              document: null,
              saved: null,
              past: [],
              future: [],
              selection: [],
              selected: null,
            });
            setCameraDirty(false);
            setPage("home");
            await refresh();
          })
        }
      >
        <span className="brand-symbol">
          <Mark />
        </span>
      </button>
      <div className="project-title">
        <input
          aria-label="Nombre del proyecto"
          value={doc.name}
          onChange={(e) =>
            state.commit((d) => {
              d.name = e.target.value || "Mi proyecto";
            })
          }
        />
        <small>
          {dirty ? "Cambios sin guardar" : "Guardado"} · {doc.nodes.length}{" "}
          elementos
        </small>
      </div>
      <nav className="top-navigation" aria-label="Navegación del estudio">
        <button
          onClick={() => setDialog("settings")}
          title="Tema, escala y distribución"
        >
          Configuración
        </button>
        <button
          aria-label="Biblioteca de modelos"
          aria-pressed={drawer && !focus}
          title={`Abrir o cerrar biblioteca · ${shortcutLabel(shortcuts.library)}`}
          onClick={() => {
            setFocus(false);
            setDrawer(!drawer || focus);
            setResourceTab("library");
          }}
        >
          Biblioteca
        </button>
        <button
          onClick={() => setDialog("shortcuts")}
          title={`Atajos y navegación · ${shortcutLabel(shortcuts.help)}`}
        >
          Ayuda
        </button>
      </nav>
      <div className="top-actions">
        <button
          title={`Deshacer · ${shortcutLabel(shortcuts.undo)}`}
          disabled={!state.past.length || !!busy}
          onClick={state.undo}
        >
          ↶
        </button>
        <button
          title={`Rehacer · ${shortcutLabel(shortcuts.redo)}`}
          disabled={!state.future.length || !!busy}
          onClick={state.redo}
        >
          ↷
        </button>
        <button
          disabled={!!busy}
          onClick={() => void run("Guardando proyecto…", save)}
        >
          Guardar
        </button>
        <button
          disabled={!!busy || !doc.nodes.length}
          onClick={() => void run("Preparando presentación…", showPresentation)}
        >
          Presentar
        </button>
        <button
          className="primary"
          disabled={!!busy || !doc.nodes.length}
          onClick={() => {
            setDialog("export");
            if (native)
              void invoke<{ version: string }>("encoder_probe")
                .then((v) => setEncoder(v.version))
                .catch((e) => setEncoder(String(e)));
          }}
        >
          Exportar ↗
        </button>
      </div>
    </header>
  );
}
