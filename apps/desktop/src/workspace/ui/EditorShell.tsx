import { PanelResize } from "../../EditorChrome";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { ComponentProps } from "react";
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
  ComponentProps<typeof TopBar> &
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
  return (
    <div className={`editor ${focus ? "focus" : ""}`}>
      <TopBar {...props} />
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
        {inspectorOpen && (
          <PanelResize
            value={rightWidth}
            onChange={setRightWidth}
            side="right"
          />
        )}
        <Inspector {...props} />
      </div>
      <LibraryDrawer {...props} />
      <EditorStatus {...props} />
    </div>
  );
}
