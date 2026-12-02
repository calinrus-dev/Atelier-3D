import { t as uiText } from "../../../../../packages/i18n";
import type { ComponentProps } from "react";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import { CatalogManagerDialog } from "./CatalogManagerDialog";
import { ResourcePacksDialog } from "./ResourcePacksDialog";
import { OutputsDialog } from "./OutputsDialog";
import { SettingsDialog } from "./SettingsDialog";
import { PaletteDialog } from "./PaletteDialog";
import { PrecisionDialog } from "./PrecisionDialog";
import { PublishedLinkDialog } from "./PublishedLinkDialog";
import { BudgetDialog } from "./BudgetDialog";
import { PlanImportDialog } from "./PlanImportDialog";
import { RecoveryDialog } from "./RecoveryDialog";
import { HelpDialog } from "./HelpDialog";
import { ImportDialog } from "./ImportDialog";
import { LibraryDialog } from "./LibraryDialog";
import { OptionDialog } from "./OptionDialog";
import { RoomDialog } from "./RoomDialog";
import { CatalogDialog } from "./CatalogDialog";
import { TemplatesDialog } from "./TemplatesDialog";
import { FilmDialog } from "./FilmDialog";
import { ComparisonDialog } from "./ComparisonDialog";
import { VideoJobsDialog } from "./VideoJobsDialog";
import { ScenariosDialog } from "./ScenariosDialog";
import { NotebookPanel } from "../../NotebookPanel";
import { PhotoDialog } from "./PhotoDialog";
import { ExportDialog } from "./ExportDialog";

type Input = Pick<WorkspaceLayout, "dialog"> &
  ComponentProps<typeof CatalogManagerDialog> &
  ComponentProps<typeof ResourcePacksDialog> &
  ComponentProps<typeof OutputsDialog> &
  ComponentProps<typeof SettingsDialog> &
  ComponentProps<typeof PaletteDialog> &
  ComponentProps<typeof PrecisionDialog> &
  ComponentProps<typeof PublishedLinkDialog> &
  ComponentProps<typeof BudgetDialog> &
  ComponentProps<typeof PlanImportDialog> &
  ComponentProps<typeof RecoveryDialog> &
  ComponentProps<typeof HelpDialog> &
  ComponentProps<typeof ImportDialog> &
  ComponentProps<typeof LibraryDialog> &
  ComponentProps<typeof OptionDialog> &
  ComponentProps<typeof RoomDialog> &
  ComponentProps<typeof CatalogDialog> &
  ComponentProps<typeof TemplatesDialog> &
  ComponentProps<typeof FilmDialog> &
  ComponentProps<typeof ComparisonDialog> &
  ComponentProps<typeof VideoJobsDialog> &
  ComponentProps<typeof ScenariosDialog> &
  ComponentProps<typeof PhotoDialog> &
  ComponentProps<typeof ExportDialog>;

/** Mount only the active dialog. Drafts that must survive closing live in their feature hook. */
export function WorkspaceDialogs(props: Input) {
  switch (props.dialog) {
    case "catalog-manager":
      return <CatalogManagerDialog {...props} />;
    case "resource-packs":
      return <ResourcePacksDialog {...props} />;
    case "outputs":
      return <OutputsDialog {...props} />;
    case "settings":
      return <SettingsDialog {...props} />;
    case "palette":
      return <PaletteDialog {...props} />;
    case "precision":
      return <PrecisionDialog {...props} />;
    case "published-link":
      return <PublishedLinkDialog {...props} />;
    case "budget":
      return <BudgetDialog {...props} />;
    case "plan-import":
      return <PlanImportDialog {...props} />;
    case "recovery":
      return <RecoveryDialog {...props} />;
    case "shortcuts":
      return <HelpDialog {...props} />;
    case "import":
      return <ImportDialog {...props} />;
    case "library":
      return <LibraryDialog {...props} />;
    case "option":
      return <OptionDialog {...props} />;
    case "room":
      return <RoomDialog {...props} />;
    case "catalog":
      return <CatalogDialog {...props} />;
    case "templates":
      return <TemplatesDialog {...props} />;
    case "film":
      return <FilmDialog {...props} />;
    case "comparison":
      return <ComparisonDialog {...props} />;
    case "video-jobs":
      return <VideoJobsDialog {...props} />;
    case "scenarios":
      return <ScenariosDialog {...props} />;
    case "notebook":
      return props.doc && <NotebookPanel doc={props.doc} close={()=>props.setDialog(null)} />;
    case "photo":
      return <PhotoDialog {...props} />;
    case "export":
      return <ExportDialog {...props} />;
    case null:
      return null;
    default: {
      const unreachable: never = props.dialog;
      throw new Error(uiText("Diálogo desconocido: {0}", [unreachable]));
    }
  }
}
