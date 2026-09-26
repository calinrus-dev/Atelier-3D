import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { CatalogPanel } from "../../CatalogPanel";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Catalogs } from "../useCatalogs";
import type { Feedback } from "../useFeedback";
import type { Placement } from "../usePlacement";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Catalogs, "catalogItems"> &
  Pick<Feedback, "busy" | "run"> &
  Pick<Placement, "useCatalogItem">;

export function CatalogDialog(props: Input) {
  const { dialog, setDialog, catalogItems, busy, run, useCatalogItem } = props;
  return (
    <DialogBox
      title={uiText("Catálogo de muebles")}
      description={uiText(
        "Modelos incluidos con autor, licencia y dimensiones. Selecciona uno y colócalo en la escena.",
      )}
      open={dialog === "catalog"}
      onClose={() => setDialog(null)}
    >
      <button onClick={() => setDialog("catalog-manager")}>
        {uiText("Catálogos personales, de proyecto y recursos…")}
      </button>
      <CatalogPanel
        items={catalogItems}
        busy={!!busy}
        onInsert={(item) =>
          void run(uiText("Preparando modelo…"), () => useCatalogItem(item))
        }
      />
    </DialogBox>
  );
}
