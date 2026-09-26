import { useState, useEffect, useCallback } from "react";
import { type ViewMode } from "../../../../packages/viewer-runtime/Viewport";
import { useShortcuts } from "../../../../packages/viewer-runtime/shortcuts";
import {
  readNavigation,
  type NavigationSettings,
} from "../../../../packages/viewer-runtime/interaction";
import { useEditor } from "../store";
import {
  containingRoom,
  furnitureSelection,
} from "../../../../packages/document/organization";
import { native } from "../backend";
import type { EditorSession } from "./useEditorSession";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { RoomDraft } from "./useRoomDraft";

type Input = Pick<EditorSession, "state" | "page" | "navigationRef"> &
  Pick<WorkspaceLayout, "setInspectorOpen" | "setExpanded"> &
  Pick<RoomDraft, "setActiveRoomId">;

export function useNavigationState(props: Input) {
  const {
    state,
    page,
    navigationRef,
    setInspectorOpen,
    setExpanded,
    setActiveRoomId,
  } = props;
  const [viewMode, setViewMode] = useState<ViewMode>("scene");
  const [drawWall, setDrawWall] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [anchoring, setAnchoring] = useState(false),
    [anchorNormal, setAnchorNormal] = useState(false);
  useEffect(() => {
    setAnchoring(false);
  }, [state.selected, page]);
  const [measurementUnit, setMeasurementUnit] = useState<"m" | "cm" | "mm">(
    "m",
  );
  useEffect(() => {
    if (!measuring) return;
    const stop = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMeasuring(false);
      }
    };
    window.addEventListener("keydown", stop, true);
    return () => window.removeEventListener("keydown", stop, true);
  }, [measuring]);
  const [isolated, setIsolated] = useState<string[] | null>(null);
  const shortcuts = useShortcuts();
  const [navigationSettings, setNavigationSettings] = useState(readNavigation);
  const [snap, setSnap] = useState(
    () => localStorage.getItem("atelier-snap") === "true",
  );
  useEffect(() => {
    localStorage.setItem(
      "atelier-navigation",
      JSON.stringify(navigationSettings),
    );
  }, [navigationSettings]);
  useEffect(() => {
    localStorage.setItem("atelier-snap", String(snap));
  }, [snap]);
  const changeNavigation = (patch: Partial<NavigationSettings>) =>
    setNavigationSettings((v) => ({ ...v, ...patch }));
  const selectTreeNode = (id: string, additive = false) => {
    const current = useEditor.getState();
    current.select(id, additive);
    setInspectorOpen(true);
    setSlot(0);
    const room = containingRoom(current.document?.nodes ?? [], id);
    if (room) setActiveRoomId(room.id);
    if (additive || navigationSettings.treeSelection === "keep") return;
    setIsolated(null);
    if (navigationSettings.treeSelection === "isolate") setViewMode("product");
    else if (viewMode !== "plan") setViewMode("scene");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => navigationRef.current?.frame?.([id])),
    );
  };
  const [slot, setSlot] = useState(0);
  const selectNode = useCallback((id: string | null, additive?: boolean) => {
    const nodes = useEditor.getState().document?.nodes ?? [];
    const picked = furnitureSelection(nodes, id);
    useEditor.getState().select(picked, additive);
    if (id) setInspectorOpen(true);
    const room = containingRoom(nodes, id);
    if (room) setActiveRoomId(room.id);
    if (id) {
      const parents: Record<string, boolean> = {};
      let node = nodes.find((n) => n.id === picked);
      while (node?.parentId) {
        parents[node.parentId] = true;
        node = nodes.find((n) => n.id === node!.parentId);
      }
      setExpanded((current) => ({ ...current, ...parents }));
      requestAnimationFrame(() =>
        document
          .querySelector(".tree-node.selected")
          ?.scrollIntoView({ block: "nearest" }),
      );
    }
    setSlot(0);
  }, []);
  const [compare, setCompare] = useState<string | null>(null);
  const [proportions, setProportions] = useState(true);
  useEffect(() => {
    if (!native) return;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey && !(e.target instanceof HTMLCanvasElement))
        e.preventDefault();
    };
    window.addEventListener("wheel", wheel, { passive: false });
    return () => window.removeEventListener("wheel", wheel);
  }, []);
  return {
    viewMode,
    setViewMode,
    drawWall,
    setDrawWall,
    measuring,
    setMeasuring,
    anchoring,
    setAnchoring,
    anchorNormal,
    setAnchorNormal,
    measurementUnit,
    setMeasurementUnit,
    isolated,
    setIsolated,
    shortcuts,
    navigationSettings,
    snap,
    setSnap,
    changeNavigation,
    selectTreeNode,
    slot,
    setSlot,
    selectNode,
    compare,
    setCompare,
    proportions,
    setProportions,
  };
}
export type NavigationState = ReturnType<typeof useNavigationState>;
