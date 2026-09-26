import { t as uiText } from "../../../../../packages/i18n";
import { HomeScreen } from "../../HomeScreen";
import { native, readProject, invoke, saveProject } from "../../backend";
import { validateProject } from "../../../../../packages/document";
import type { EditorSession } from "../useEditorSession";
import type { Feedback } from "../useFeedback";
import type { ProjectCommands } from "../useProjectCommands";
import type { ModelImport } from "../useModelImport";
import type { ArchitectureCommands } from "../useArchitectureCommands";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Tutorial } from "../useTutorial";

type Input = Pick<
  EditorSession,
  "recents" | "setProjectName" | "setProjectAction"
> &
  Pick<Feedback, "busy" | "run" | "setNotice"> &
  Pick<ProjectCommands, "openDoc" | "makeNew" | "refresh"> &
  Pick<ModelImport, "choose" | "demo"> &
  Pick<ArchitectureCommands, "createTemplate"> &
  Pick<WorkspaceLayout, "setDialog"> &
  Pick<Tutorial, "setTutorialRequest">;

export function ProjectHome(props: Input) {
  const {
    recents,
    setProjectName,
    setProjectAction,
    busy,
    run,
    setNotice,
    openDoc,
    makeNew,
    refresh,
    choose,
    demo,
    createTemplate,
    setDialog,
    setTutorialRequest,
  } = props;
  return (
    <HomeScreen
      recents={recents}
      busy={!!busy}
      native={native}
      onOpen={(p) =>
        void run("Abriendo…", async () => openDoc(await readProject(p.id)))
      }
      onNew={() => void run(uiText("Creando proyecto…"), makeNew)}
      onImport={() =>
        void run("Importando…", async () => {
          await makeNew();
          await choose();
        })
      }
      onPortable={() =>
        void run(uiText("Abriendo proyecto…"), async () => {
          const d = await invoke<unknown>("portable_open");
          if (d) openDoc(validateProject(d));
        })
      }
      onTemplate={(t) =>
        void run(uiText("Preparando {0}…", [t.name.toLowerCase()]), () =>
          createTemplate(t),
        )
      }
      onDemo={() => void run(uiText("Cargando salón demo…"), demo)}
      onCatalog={() => setDialog("catalog-manager")}
      onSettings={() => setDialog("settings")}
      onTutorial={() => {
        setDialog(null);
        setTutorialRequest((n) => n + 1);
      }}
      onRename={(project) => {
        setProjectName(project.name);
        setProjectAction({ kind: "rename", project });
      }}
      onDelete={(project) => setProjectAction({ kind: "delete", project })}
      onDuplicate={(p) =>
        void run(uiText("Duplicando proyecto…"), async () => {
          const copy = await readProject(p.id);
          copy.id = crypto.randomUUID();
          copy.name += " · copia";
          copy.modified = new Date().toISOString();
          await saveProject(copy, p.thumbnail || undefined);
          await refresh();
          setNotice(
            uiText("Proyecto duplicado. La copia tiene sus propias ediciones."),
          );
        })
      }
    />
  );
}
