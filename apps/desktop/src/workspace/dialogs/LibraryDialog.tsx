import { DialogBox } from "../../EditorChrome";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Feedback } from "../useFeedback";
import type { LibraryCommands } from "../useLibraryCommands";
import type { Catalogs } from "../useCatalogs";
import type { EditorSession } from "../useEditorSession";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Feedback, "busy" | "run"> &
  Pick<LibraryCommands, "register"> &
  Pick<
    Catalogs,
    | "libName"
    | "setLibName"
    | "category"
    | "setCategory"
    | "scope"
    | "setScope"
    | "scopeProjects"
    | "setScopeProjects"
  > &
  Pick<EditorSession, "recents" | "doc">;

export function LibraryDialog(props: Input) {
  const {
    dialog,
    setDialog,
    busy,
    run,
    register,
    libName,
    setLibName,
    category,
    setCategory,
    scope,
    setScope,
    scopeProjects,
    setScopeProjects,
    recents,
    doc,
  } = props;
  return (
    <DialogBox
      title="Guardar recurso"
      description="Confirma que este grupo representa una pieza reutilizable. La revisión conserva sus matrices y referencias."
      open={dialog === "library"}
      onClose={() => setDialog(null)}
      footer={
        <button
          className="primary"
          disabled={!!busy}
          onClick={() => void run("Guardando recurso…", register)}
        >
          Guardar revisión
        </button>
      }
    >
      <label>
        Nombre
        <input value={libName} onChange={(e) => setLibName(e.target.value)} />
      </label>
      <label>
        Categoría
        <input value={category} onChange={(e) => setCategory(e.target.value)} />
      </label>
      <label>
        Disponible en
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all-projects">Todos los proyectos</option>
          <option value="selected-projects">Proyectos elegidos</option>
          <option value="single-project">Solo este proyecto</option>
        </select>
      </label>
      {scope === "selected-projects" &&
        [
          ...recents,
          ...(doc && !recents.some((r) => r.id === doc.id)
            ? [{ id: doc.id, name: doc.name }]
            : []),
        ].map((p) => (
          <label className="check" key={p.id}>
            <input
              type="checkbox"
              checked={scopeProjects.includes(p.id)}
              onChange={(e) =>
                setScopeProjects((v) =>
                  e.target.checked
                    ? [...v, p.id]
                    : v.filter((id) => id !== p.id),
                )
              }
            />
            {p.name}
          </label>
        ))}
    </DialogBox>
  );
}
