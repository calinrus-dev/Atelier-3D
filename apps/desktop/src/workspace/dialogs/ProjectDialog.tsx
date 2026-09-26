import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { deleteProject, readProject, saveProject } from "../../backend";
import type { EditorSession } from "../useEditorSession";
import type { Feedback } from "../useFeedback";
import type { ProjectCommands } from "../useProjectCommands";

type Input = Pick<
  EditorSession,
  "projectAction" | "setProjectAction" | "projectName" | "setProjectName"
> &
  Pick<Feedback, "busy" | "run"> &
  Pick<ProjectCommands, "refresh">;

export function ProjectDialog(props: Input) {
  const {
    projectAction,
    setProjectAction,
    projectName,
    setProjectName,
    busy,
    run,
    refresh,
  } = props;
  return (
    <DialogBox
      title={
        projectAction?.kind === "delete"
          ? uiText("Eliminar proyecto")
          : uiText("Renombrar proyecto")
      }
      description={
        projectAction?.kind === "delete"
          ? uiText(
              "Se retira de tus proyectos. Sus modelos compartidos y exportaciones se conservan.",
            )
          : uiText(
              "El nombre identifica el proyecto; sus modelos y ajustes se conservan.",
            )
      }
      open={!!projectAction}
      onClose={() => setProjectAction(null)}
      footer={
        <button
          className="primary"
          disabled={
            !!busy || (projectAction?.kind === "rename" && !projectName.trim())
          }
          onClick={() =>
            void run(uiText("Actualizando proyecto…"), async () => {
              if (!projectAction) return;
              if (projectAction.kind === "delete")
                await deleteProject(projectAction.project.id);
              else {
                const d = await readProject(projectAction.project.id);
                d.name = projectName.trim();
                d.modified = new Date().toISOString();
                await saveProject(
                  d,
                  projectAction.project.thumbnail || undefined,
                );
              }
              await refresh();
              setProjectAction(null);
            })
          }
        >
          {projectAction?.kind === "delete"
            ? uiText("Eliminar proyecto")
            : uiText("Guardar nombre")}
        </button>
      }
    >
      {projectAction?.kind === "rename" ? (
        <label>
          {uiText("Nombre del proyecto")}
          <input
            autoFocus
            aria-label={uiText("Nuevo nombre del proyecto")}
            maxLength={180}
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
        </label>
      ) : (
        <p>
          <strong>{projectAction?.project.name}</strong>
        </p>
      )}
    </DialogBox>
  );
}
