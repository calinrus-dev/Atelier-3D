import { PanelResize } from "../../EditorChrome";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import { lazy, Suspense, useState, type ComponentProps } from "react";
import type { EditorSession } from "../useEditorSession";
import type { ProjectCommands } from "../useProjectCommands";
const AgentPanel = lazy(() => import("../../agent/AgentPanel"));
import { TopBar } from "./TopBar";
import { RibbonHeading } from "./RibbonHeading";
import { EditRibbon } from "./EditRibbon";
import { ContextRibbon } from "./ContextRibbon";
import { ActivityBar } from "./ActivityBar";
import { HierarchyPanel } from "./HierarchyPanel";
import { SceneCanvas } from "./SceneCanvas";
import { Inspector } from "../inspector/Inspector";
import { LibraryDrawer } from "./LibraryDrawer";
import { EditorStatus } from "./EditorStatus";

type Input = Pick<
  WorkspaceLayout,
  | "focus"
  | "toolTab"
  | "hierarchyOpen"
  | "leftWidth"
  | "setLeftWidth"
  | "inspectorOpen"
  | "rightWidth"
  | "setRightWidth"
> &
  Omit<ComponentProps<typeof TopBar>, "agentOpen" | "toggleAgent"> &
  Pick<EditorSession, "cameraRef"> &
  Pick<ProjectCommands, "renderImage"> &
  ComponentProps<typeof RibbonHeading> &
  ComponentProps<typeof EditRibbon> &
  ComponentProps<typeof ContextRibbon> &
  ComponentProps<typeof ActivityBar> &
  ComponentProps<typeof HierarchyPanel> &
  ComponentProps<typeof SceneCanvas> &
  ComponentProps<typeof Inspector> &
  ComponentProps<typeof LibraryDrawer> &
  ComponentProps<typeof EditorStatus>;

export function EditorShell(props: Input) {
  const {
    focus,
    toolTab,
    hierarchyOpen,
    leftWidth,
    setLeftWidth,
    inspectorOpen,
    rightWidth,
    setRightWidth,
  } = props;
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentUsed, setAgentUsed] = useState(false);
  return (
    <div className={`editor ${focus ? "focus" : ""}`}>
      <TopBar
        {...props}
        agentOpen={agentOpen}
        toggleAgent={() => {
          props.setFocus(false);
          setAgentUsed(true);
          setAgentOpen(!agentOpen);
        }}
      />
      <RibbonHeading {...props} />
      {toolTab === "edit" ? (
        <EditRibbon {...props} />
      ) : (
        <ContextRibbon {...props} />
      )}
      <div className="workspace">
        <ActivityBar {...props} />
        <HierarchyPanel {...props} />
        {hierarchyOpen && (
          <PanelResize value={leftWidth} onChange={setLeftWidth} side="left" />
        )}
        <SceneCanvas {...props} />
        {!agentOpen && inspectorOpen && (
          <PanelResize
            value={rightWidth}
            onChange={setRightWidth}
            side="right"
          />
        )}
        {!agentOpen && <Inspector {...props} />}
        {agentUsed && props.doc && (
          <div
            hidden={!agentOpen}
            style={agentOpen ? { display: "contents" } : undefined}
          >
            <Suspense fallback={null}>
              <AgentPanel
                key={props.doc.id}
                projectId={props.doc.id}
                visible={agentOpen}
                renderImage={props.renderImage}
                cameraRef={props.cameraRef}
                hide={() => setAgentOpen(false)}
              />
            </Suspense>
          </div>
        )}
      </div>
      <LibraryDrawer {...props} />
      <EditorStatus {...props} />
    </div>
  );
}
