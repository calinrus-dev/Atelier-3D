import { useEditorSession } from "./useEditorSession";
import { useFeedback } from "./useFeedback";
import { useWorkspaceLayout } from "./useWorkspaceLayout";
import { useRoomDraft } from "./useRoomDraft";
import { useNavigationState } from "./useNavigationState";
import { useAppearance } from "./useAppearance";
import { usePlacementDraft } from "./usePlacementDraft";
import { useCatalogs } from "./useCatalogs";
import { useExportSettings } from "./useExportSettings";
import { useWorkspaceVideo } from "./useWorkspaceVideo";
import { useSelection } from "./useSelection";
import { useProjectCommands } from "./useProjectCommands";
import { useAutosave } from "./useAutosave";
import { useModelImport } from "./useModelImport";
import { useTransforms } from "./useTransforms";
import { useObjectCommands } from "./useObjectCommands";
import { useLibraryCommands } from "./useLibraryCommands";
import { usePresentation } from "./usePresentation";
import { useOutputCommands } from "./useOutputCommands";
import { useWebExport } from "./useWebExport";
import { useOptions } from "./useOptions";
import { useArchitectureCommands } from "./useArchitectureCommands";
import { usePlacement } from "./usePlacement";
import { useScenarios } from "./useScenarios";
import { useFilm } from "./useFilm";
import { useTutorial } from "./useTutorial";
import { useEditorActions } from "./useEditorActions";
import { useEditorKeyboard } from "./useEditorKeyboard";
import { useAutomationAPI } from "../automation-api";

/** Wire feature services in dependency order; state and behavior belong to each feature hook. */
export function useWorkspace() {
  const editorSession = useEditorSession();
  const feedback = useFeedback();
  const workspaceLayout = useWorkspaceLayout({ ...editorSession });
  const roomDraft = useRoomDraft();
  const navigationState = useNavigationState({
    ...editorSession,
    ...workspaceLayout,
    ...roomDraft,
  });
  const appearance = useAppearance({ ...feedback });
  const placementDraft = usePlacementDraft();
  const catalogs = useCatalogs({
    ...feedback,
    ...workspaceLayout,
    ...placementDraft,
  });
  const exportSettings = useExportSettings({ ...editorSession });
  const workspaceVideo = useWorkspaceVideo({
    ...editorSession,
    ...exportSettings,
    ...feedback,
  });
  const selection = useSelection({
    ...editorSession,
    ...roomDraft,
    ...navigationState,
  });
  const projectCommands = useProjectCommands({
    ...editorSession,
    ...catalogs,
    ...feedback,
    ...navigationState,
    ...placementDraft,
  });
  useAutosave({
    ...workspaceVideo,
    ...feedback,
    ...projectCommands,
    ...editorSession,
  });
  const modelImport = useModelImport({
    ...feedback,
    ...workspaceLayout,
    ...workspaceVideo,
    ...editorSession,
    ...selection,
    ...projectCommands,
  });
  const transforms = useTransforms({
    ...editorSession,
    ...placementDraft,
    ...selection,
    ...navigationState,
  });
  const objectCommands = useObjectCommands({
    ...editorSession,
    ...selection,
    ...feedback,
    ...placementDraft,
    ...navigationState,
    ...roomDraft,
    ...transforms,
    ...workspaceLayout,
  });
  const libraryCommands = useLibraryCommands({
    ...selection,
    ...editorSession,
    ...catalogs,
    ...projectCommands,
    ...workspaceLayout,
    ...feedback,
    ...placementDraft,
    ...navigationState,
  });
  const presentation = usePresentation({
    ...editorSession,
    ...exportSettings,
    save: projectCommands.save,
  });
  const outputCommands = useOutputCommands({
    ...editorSession,
    ...selection,
    ...exportSettings,
    ...feedback,
    ...projectCommands,
  });
  const webExport = useWebExport({
    ...editorSession,
    ...exportSettings,
    ...projectCommands,
    ...outputCommands,
    ...workspaceLayout,
  });
  const options = useOptions({
    ...selection,
    ...editorSession,
    ...feedback,
    ...workspaceLayout,
    ...navigationState,
  });
  const architectureCommands = useArchitectureCommands({
    ...roomDraft,
    ...editorSession,
    ...selection,
    ...navigationState,
    ...workspaceLayout,
    ...projectCommands,
    ...catalogs,
    ...feedback,
  });
  const placement = usePlacement({
    ...editorSession,
    ...placementDraft,
    ...selection,
    ...navigationState,
    ...workspaceLayout,
    ...feedback,
    ...catalogs,
    ...libraryCommands,
  });
  const scenarios = useScenarios({ ...editorSession, ...navigationState });
  const film = useFilm({ ...editorSession, ...selection, ...workspaceLayout });
  const tutorial = useTutorial({
    ...editorSession,
    ...projectCommands,
    ...workspaceLayout,
    ...roomDraft,
    ...placementDraft,
    ...navigationState,
    ...feedback,
    ...presentation,
  });
  const editorActions = useEditorActions({
    ...feedback,
    ...projectCommands,
    ...navigationState,
    ...editorSession,
    ...modelImport,
    ...roomDraft,
    ...workspaceLayout,
    ...placementDraft,
    ...selection,
    ...objectCommands,
    ...film,
    ...workspaceVideo,
  });
  useEditorKeyboard({
    ...placementDraft,
    ...navigationState,
    ...workspaceLayout,
    ...workspaceVideo,
    ...feedback,
    ...editorSession,
    ...projectCommands,
    ...exportSettings,
    ...selection,
    ...transforms,
    ...roomDraft,
    ...objectCommands,
  });
  useAutomationAPI(editorSession.built);
  const props = {
    ...editorSession,
    ...feedback,
    ...workspaceLayout,
    ...roomDraft,
    ...navigationState,
    ...appearance,
    ...placementDraft,
    ...catalogs,
    ...exportSettings,
    ...workspaceVideo,
    ...selection,
    ...projectCommands,
    ...modelImport,
    ...transforms,
    ...objectCommands,
    ...libraryCommands,
    ...presentation,
    ...outputCommands,
    ...webExport,
    ...options,
    ...architectureCommands,
    ...placement,
    ...scenarios,
    ...film,
    ...tutorial,
    ...editorActions,
  };
  return props;
}
