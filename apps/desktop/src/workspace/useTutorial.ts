import { t as uiText } from "../../../../packages/i18n";
import { useState } from "react";
import { readProject, saveProject } from "../backend";
import { newProject, defaultRoom } from "../../../../packages/document";
import { type TutorialAction } from "../GuidedTutorial";
import { useEditor } from "../store";
import type { EditorSession } from "./useEditorSession";
import type { ProjectCommands } from "./useProjectCommands";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { RoomDraft } from "./useRoomDraft";
import type { PlacementDraft } from "./usePlacementDraft";
import type { NavigationState } from "./useNavigationState";
import type { Feedback } from "./useFeedback";
import type { Presentation } from "./usePresentation";

type Input = Pick<
  EditorSession,
  "doc" | "state" | "cameraDirty" | "navigationRef"
> &
  Pick<ProjectCommands, "save" | "openDoc" | "refresh"> &
  Pick<
    WorkspaceLayout,
    | "setDialog"
    | "setFocus"
    | "setHierarchyOpen"
    | "setInspectorOpen"
    | "setToolTab"
  > &
  Pick<RoomDraft, "setRoomEditId" | "setRoom"> &
  Pick<PlacementDraft, "setReplaceId"> &
  Pick<NavigationState, "setViewMode" | "selectNode"> &
  Pick<Feedback, "run"> &
  Pick<Presentation, "showPresentation">;

export function useTutorial(props: Input) {
  const {
    doc,
    state,
    cameraDirty,
    navigationRef,
    save,
    openDoc,
    refresh,
    setDialog,
    setFocus,
    setHierarchyOpen,
    setInspectorOpen,
    setToolTab,
    setRoomEditId,
    setRoom,
    setReplaceId,
    setViewMode,
    selectNode,
    run,
    showPresentation,
  } = props;
  const [tutorialRequest, setTutorialRequest] = useState(0);
  const startTutorial = async (projectId?: string) => {
    if (doc && (doc !== state.saved || cameraDirty)) await save();
    const next = projectId
      ? await readProject(projectId)
      : newProject("Práctica de Atelier");
    await saveProject(next);
    openDoc(next);
    await refresh();
    setDialog(null);
    setFocus(false);
    setHierarchyOpen(true);
    setInspectorOpen(true);
    setToolTab("edit");
    return next.id;
  };
  const tutorialAction = (action: TutorialAction) => {
    setFocus(false);
    setHierarchyOpen(true);
    setInspectorOpen(true);
    if (action === "room") {
      setRoomEditId(null);
      setRoom(defaultRoom);
      setDialog("room");
    }
    if (action === "furniture") {
      setReplaceId(null);
      setDialog("catalog");
    }
    if (action === "navigate") {
      setViewMode("scene");
      navigationRef.current?.fit();
      document.querySelector<HTMLElement>(".scene-viewport")?.focus();
    }
    if (action === "edit") {
      const node =
        doc?.nodes.find((n) => n.catalogId) ??
        doc?.nodes.find(
          (n) =>
            !n.surfaceRole &&
            !n.roomConfig &&
            doc.nodes.some((r) => r.id === n.parentId && r.roomConfig),
        );
      if (node) {
        selectNode(node.id);
        useEditor.setState({ tool: "translate" });
      }
    }
    if (action === "save") void run(uiText("Guardando proyecto…"), save);
    if (action === "present")
      void run(uiText("Preparando presentación…"), showPresentation);
    if (action === "export") setDialog("export");
  };
  return { tutorialRequest, setTutorialRequest, startTutorial, tutorialAction };
}
export type Tutorial = ReturnType<typeof useTutorial>;
