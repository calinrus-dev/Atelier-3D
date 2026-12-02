import { useState, useRef, useCallback, useEffect } from "react";
import { useEditor } from "../store";
import { closeCommandMenus } from "../CommandMenu";
import type { EditorSession } from "./useEditorSession";

type Input = Pick<EditorSession, "projectAction" | "page">;

export function useWorkspaceLayout(props: Input) {
  const { projectAction, page } = props;
  const [toolTab, setToolTab] = useState<"edit" | "room" | "view" | "video">(
    "edit",
  );
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [hierarchyOpen, setHierarchyOpen] = useState(
    () => localStorage.getItem("atelier-tree-open") !== "false",
  );
  const [drawer, setDrawer] = useState(
    localStorage.getItem("atelier-library-open-v2") === "true",
  );
  const [showGrid, setShowGrid] = useState(
    localStorage.getItem("atelier-grid") === "true",
  );
  const [resourceTab, setResourceTab] = useState<"library" | "scene">(
    "library",
  );
  const [focus, setFocus] = useState(false);
  const [leftWidth, setLeftWidth] = useState(() =>
    Math.max(
      150,
      Math.min(320, Number(localStorage.getItem("atelier-left-width")) || 190),
    ),
  );
  const [rightWidth, setRightWidth] = useState(() =>
    Math.max(
      220,
      Math.min(360, Number(localStorage.getItem("atelier-right-width")) || 240),
    ),
  );
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const context = useCallback((id: string, x: number, y: number) => {
    if (!useEditor.getState().selection.includes(id))
      useEditor.getState().select(id);
    closeCommandMenus();
    setContextMenu({ x, y });
  }, []);
  const [dialog, setDialog] = useState<
    | null
    | "import"
    | "export"
    | "library"
    | "option"
    | "room"
    | "shortcuts"
    | "catalog"
    | "templates"
    | "film"
    | "comparison"
    | "outputs"
    | "catalog-manager"
    | "settings"
    | "recovery"
    | "precision"
    | "budget"
    | "plan-import"
    | "palette"
    | "resource-packs"
    | "published-link"
    | "notebook"
    | "photo"
    | "scenarios"
    | "video-jobs"
  >(null);
  useEffect(() => {
    if (dialog)
      document
        .querySelectorAll<HTMLDetailsElement>(".create-menu[open]")
        .forEach((el) => {
          el.open = false;
        });
  }, [dialog]);
  useEffect(() => {
    closeCommandMenus();
    setContextMenu(null);
  }, [dialog, projectAction, toolTab, page]);
  useEffect(() => {
    localStorage.setItem("atelier-library-open-v2", String(drawer));
    localStorage.setItem("atelier-grid", String(showGrid));
  }, [drawer, showGrid]);
  useEffect(() => {
    localStorage.setItem("atelier-left-width", String(leftWidth));
    localStorage.setItem("atelier-right-width", String(rightWidth));
  }, [leftWidth, rightWidth]);
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const wheel = (e: WheelEvent) => {
      if (
        !e.ctrlKey &&
        strip.scrollWidth > strip.clientWidth &&
        Math.abs(e.deltaY) > Math.abs(e.deltaX)
      ) {
        e.preventDefault();
        strip.scrollLeft += e.deltaY;
      }
    };
    strip.addEventListener("wheel", wheel, { passive: false });
    return () => strip.removeEventListener("wheel", wheel);
  }, [drawer, focus, resourceTab, page]);
  useEffect(() => {
    if (contextMenu)
      document
        .querySelector<HTMLButtonElement>(".context-menu button")
        ?.focus();
  }, [contextMenu]);
  useEffect(() => {
    localStorage.setItem("atelier-tree-open", String(hierarchyOpen));
  }, [hierarchyOpen]);
  const applyLayout = (
    preset: "editing" | "materials" | "presentation" | "custom",
  ) => {
    if (preset === "custom") {
      try {
        const value = JSON.parse(
          localStorage.getItem("atelier-layout-custom") ?? "null",
        );
        if (!value) return;
        setLeftWidth(
          Math.max(150, Math.min(320, Number(value.leftWidth) || 190)),
        );
        setRightWidth(
          Math.max(220, Math.min(360, Number(value.rightWidth) || 240)),
        );
        setHierarchyOpen(value.hierarchyOpen !== false);
        setInspectorOpen(value.inspectorOpen !== false);
        setDrawer(value.drawer === true);
        setFocus(value.focus === true);
      } catch {
        /* Ignore an invalid local preference, never the project. */
      }
      return;
    }
    setLeftWidth(190);
    setRightWidth(preset === "materials" ? 300 : 240);
    setHierarchyOpen(true);
    setInspectorOpen(true);
    setDrawer(preset === "materials");
    setFocus(preset === "presentation");
    setToolTab(preset === "presentation" ? "view" : "edit");
  };
  const saveLayout = () =>
    localStorage.setItem(
      "atelier-layout-custom",
      JSON.stringify({
        leftWidth,
        rightWidth,
        hierarchyOpen,
        inspectorOpen,
        drawer,
        focus,
      }),
    );
  return {
    applyLayout,
    saveLayout,
    toolTab,
    setToolTab,
    inspectorOpen,
    setInspectorOpen,
    hierarchyOpen,
    setHierarchyOpen,
    drawer,
    setDrawer,
    showGrid,
    setShowGrid,
    resourceTab,
    setResourceTab,
    focus,
    setFocus,
    leftWidth,
    setLeftWidth,
    rightWidth,
    setRightWidth,
    expanded,
    setExpanded,
    contextMenu,
    setContextMenu,
    stripRef,
    context,
    dialog,
    setDialog,
  };
}
export type WorkspaceLayout = ReturnType<typeof useWorkspaceLayout>;
