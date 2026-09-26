import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { CatalogManager } from "../../CatalogManager";
import { libraryVisible } from "../../../../../packages/document";
import type { PlacementDraft } from "../usePlacementDraft";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Catalogs } from "../useCatalogs";
import type { EditorSession } from "../useEditorSession";
import type { Placement } from "../usePlacement";

type Input = Pick<PlacementDraft, "replaceId"> &
  Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<
    Catalogs,
    "catalogItems" | "library" | "globalCatalogs" | "saveGlobalCatalogs"
  > &
  Pick<EditorSession, "page" | "doc" | "state"> &
  Pick<Placement, "useCatalogKey">;

export function CatalogManagerDialog(props: Input) {
  const {
    replaceId,
    dialog,
    setDialog,
    catalogItems,
    library,
    globalCatalogs,
    saveGlobalCatalogs,
    page,
    doc,
    state,
    useCatalogKey,
  } = props;
  return (
    <DialogBox
      title={replaceId ? uiText("Sustituir pieza") : uiText("Mis catálogos")}
      description={
        replaceId
          ? uiText(
              "Elige la nueva pieza. Se conservan posición y giro; las opciones ligadas a la geometría sustituida se retiran. Puedes deshacer.",
            )
          : uiText(
              "Organiza colecciones personales y selecciones de cada proyecto.",
            )
      }
      open={dialog === "catalog-manager"}
      onClose={() => setDialog(null)}
    >
      <button onClick={() => setDialog("resource-packs")}>
        {uiText("Paquetes de recursos…")}
      </button>
      <CatalogManager
        items={catalogItems}
        library={library.filter((a) =>
          page === "editor" && doc
            ? libraryVisible(a.scope, doc.id)
            : a.scope.kind === "all-projects",
        )}
        global={globalCatalogs}
        local={page === "editor" ? (doc?.catalogs ?? []) : undefined}
        onGlobal={saveGlobalCatalogs}
        onLocal={
          page === "editor"
            ? (catalogs) =>
                state.commit((d) => {
                  d.catalogs = catalogs;
                })
            : undefined
        }
        onInsert={page === "editor" ? useCatalogKey : undefined}
      />
    </DialogBox>
  );
}
