import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { ResourcePacks } from "../../ResourcePacks";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Catalogs } from "../useCatalogs";
import type { ProjectCommands } from "../useProjectCommands";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Catalogs, "library"> &
  Pick<ProjectCommands, "refresh">;

export function ResourcePacksDialog(props: Input) {
  const { dialog, setDialog, library, refresh } = props;
  return (
    <DialogBox
      title={uiText("Paquetes de recursos")}
      description={uiText(
        "Importa y comparte bibliotecas con modelos y metadatos.",
      )}
      open={dialog === "resource-packs"}
      onClose={() => setDialog(null)}
    >
      <ResourcePacks library={library} onRefresh={refresh} />
    </DialogBox>
  );
}
