import { t as uiText } from "../../../../../packages/i18n";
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
      title={uiText("Guardar recurso")}
      description={uiText(
        "Confirma que este grupo representa una pieza reutilizable. La revisión conserva sus matrices y referencias.",
      )}
      open={dialog === "library"}
      onClose={() => setDialog(null)}
      footer={
        <button
          className="primary"
          disabled={!!busy}
          onClick={() => void run(uiText("Guardando recurso…"), register)}
        >
          {uiText("Guardar revisión")}
        </button>
      }
    >
      <label>
        {uiText("Nombre")}
        <input value={libName} onChange={(e) => setLibName(e.target.value)} />
      </label>
      <label>
        {uiText("Categoría")}
        <input value={category} onChange={(e) => setCategory(e.target.value)} />
      </label>
      <label>
        {uiText("Disponible en")}
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all-projects">{uiText("Todos los proyectos")}</option>
          <option value="selected-projects">
            {uiText("Proyectos elegidos")}
          </option>
          <option value="single-project">{uiText("Solo este proyecto")}</option>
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
