import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { roomTemplates } from "../../templates";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Feedback } from "../useFeedback";
import type { ArchitectureCommands } from "../useArchitectureCommands";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Feedback, "busy" | "run"> &
  Pick<ArchitectureCommands, "createTemplate">;

export function TemplatesDialog(props: Input) {
  const { dialog, setDialog, busy, run, createTemplate } = props;
  return (
    <DialogBox
      title={uiText("Plantillas de estancias")}
      description={uiText(
        "Cada plantilla abre un nuevo proyecto editable con arquitectura y mobiliario.",
      )}
      open={dialog === "templates"}
      onClose={() => setDialog(null)}
    >
      <div className="template-grid dialog-templates">
        {roomTemplates.map((t) => (
          <button
            key={t.id}
            className="template-card"
            disabled={!!busy}
            onClick={() =>
              void run(uiText("Preparando {0}…", [t.name.toLowerCase()]), () =>
                createTemplate(t),
              )
            }
          >
            <img src={`./templates/${t.id}.png`} alt={t.name} />
            <strong>{t.name}</strong>
            <small>
              {t.size[0]} × {t.size[1]} m
            </small>
          </button>
        ))}
      </div>
    </DialogBox>
  );
}
