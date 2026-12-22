import { t as uiText } from "../../../../packages/i18n";
import { useMemo } from "react";
import { Matrix4, Object3D } from "three";
import {
  createPlacementValidator,
  validatePlacement,
} from "../../../../packages/scene-core/constraints";
import { type CatalogItem, catalogNodes } from "../catalog";
import {
  newProject,
  type SceneNode,
  type Project,
  descendants,
} from "../../../../packages/document";
import { buildScene } from "../../../../packages/scene-core";
import { playSound } from "../../../../packages/ui/sound";
import {
  settle,
  swapFurnitureLive,
} from "../../../../packages/scene-core/live-edit";
import { useEditor } from "../store";
import { cache } from "./scene-cache";
import type { EditorSession } from "./useEditorSession";
import type { PlacementDraft } from "./usePlacementDraft";
import type { Selection } from "./useSelection";
import type { NavigationState } from "./useNavigationState";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { Feedback } from "./useFeedback";
import type { Catalogs } from "./useCatalogs";
import type { LibraryCommands } from "./useLibraryCommands";

type Input = Pick<EditorSession, "doc" | "built" | "state"> &
  Pick<
    PlacementDraft,
    "pending" | "placementLimits" | "setPending" | "replaceId"
  > &
  Pick<Selection, "activeRoom"> &
  Pick<NavigationState, "setDrawWall" | "setViewMode" | "selectNode"> &
  Pick<WorkspaceLayout, "setDialog" | "setExpanded"> &
  Pick<Feedback, "setNotice" | "run"> &
  Pick<Catalogs, "catalogItems" | "library"> &
  Pick<LibraryCommands, "insert">;

export function usePlacement(props: Input) {
  const {
    doc,
    built,
    state,
    pending,
    placementLimits,
    setPending,
    replaceId,
    activeRoom,
    setDrawWall,
    setViewMode,
    selectNode,
    setDialog,
    setExpanded,
    setNotice,
    run,
    catalogItems,
    library,
    insert,
  } = props;
  const insertionValidator = useMemo(() => {
    if (!doc || !built || !pending || !placementLimits) return undefined;
    const nodes = structuredClone(pending.nodes),
      root = nodes.find((n) => n.id === pending.rootId)!;
    root.parentId = activeRoom?.id ?? null;
    const parentWorld =
      (activeRoom && built.map.get(activeRoom.id)?.matrixWorld.clone()) ||
      new Matrix4();
    const holder = new Object3D();
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(parentWorld);
    const object = pending.built.map.get(root.id)!.clone(true);
    holder.add(object);
    holder.updateMatrixWorld(true);
    const map = new Map(built.map);
    map.set(root.id, object);
    const validate = createPlacementValidator(
      { ...doc, nodes: [...doc.nodes, ...nodes] },
      map,
    );
    const inverse = parentWorld.clone().invert();
    return (matrix: number[]) =>
      validate(
        {
          [root.id]: inverse
            .clone()
            .multiply(new Matrix4().fromArray(matrix))
            .toArray(),
        },
        true,
      );
  }, [
    doc,
    built,
    pending?.built,
    pending?.nodes,
    pending?.rootId,
    activeRoom?.id,
    placementLimits,
  ]);
  const preparePlacement = async (item: CatalogItem) => {
    if (!doc) return;
    const part = await catalogNodes(item),
      previewDoc = {
        ...newProject(item.name),
        nodes: part.nodes,
        resources: part.resources,
      };
    const previewBuilt = await buildScene(previewDoc, cache);
    setPending({
      ...part,
      item,
      built: previewBuilt,
      support: item.mount,
      angle: 0,
    });
    setDrawWall(false);
    setDialog(null);
    setViewMode("scene");
    state.select(null);
    setNotice(uiText("Haz clic para colocar. R gira 90°. Esc cancela."));
  };
  const commitPlacement = async (matrix: number[]) => {
    if (!pending || !doc) return;
    const nodes = structuredClone(pending.nodes);
    const root = nodes.find((n) => n.id === pending.rootId)!;
    root.matrix = matrix;
    root.support = pending.support;
    if (activeRoom) {
      root.parentId = activeRoom.id;
      const parent = built?.map.get(activeRoom.id);
      if (parent)
        root.matrix = new Matrix4()
          .copy(parent.matrixWorld)
          .invert()
          .multiply(new Matrix4().fromArray(matrix))
          .toArray();
      setExpanded((e) => ({ ...e, [activeRoom.id]: true }));
    }
    if (placementLimits) {
      const next = {
          ...doc,
          nodes: [...doc.nodes, ...nodes],
          resources: { ...doc.resources, ...pending.resources },
        },
        candidate = await buildScene(next, cache);
      try {
        validatePlacement(
          next,
          candidate.map,
          { [root.id]: root.matrix },
          true,
        );
      } finally {
        candidate.dispose();
      }
    }
    state.commit((d) => {
      d.nodes.push(...nodes);
      Object.assign(d.resources, pending.resources);
    });
    state.select(pending.rootId);
    setPending(null);
    setNotice(uiText("Modelo colocado."));
    playSound("place");
  };
  const replacePart = async (
    nodes: SceneNode[],
    resources: Project["resources"],
    targetId = replaceId,
  ) => {
    // Loading the model takes a while: work on the project as it is now, not
    // as it was when the piece was chosen.
    const doc = useEditor.getState().document;
    if (!doc || !targetId) return;
    if (!doc.nodes.some((n) => n.id === targetId)) return;
    const { document: next } = swapFurnitureLive(doc, targetId, {
      nodes,
      resources,
    });
    const root = next.nodes.find((n) => n.id === targetId)!,
      place = [...root.matrix];
    if (placementLimits) {
      // Build only the incoming piece and test it among the pieces already on
      // screen; a full second scene would double the wait inside a headset.
      const own = descendants(next.nodes, targetId),
        around = built?.map,
        ready =
          !!around &&
          next.nodes.every((n) => own.has(n.id) || around.has(n.id));
      const candidate = await buildScene(
        ready
          ? {
              ...newProject(),
              nodes: next.nodes
                .filter((n) => own.has(n.id))
                .map((n) => (n.id === targetId ? { ...n, parentId: null } : n)),
              resources: next.resources,
            }
          : next,
        cache,
      );
      try {
        let map = candidate.map;
        if (ready) {
          const parent = root.parentId ? around.get(root.parentId) : undefined,
            holder = new Object3D();
          holder.matrixAutoUpdate = false;
          if (parent) holder.matrix.copy(parent.matrixWorld);
          holder.add(candidate.map.get(targetId)!);
          holder.updateMatrixWorld(true);
          map = new Map([...around, ...candidate.map]);
        }
        const validate = createPlacementValidator(next, map);
        root.matrix = settle(
          (matrices) => validate(matrices, true),
          targetId,
          new Matrix4().fromArray(place),
        ).toArray();
      } finally {
        candidate.dispose();
      }
    }
    const latest = useEditor.getState().document;
    let result = next;
    if (latest && latest !== doc) {
      result = swapFurnitureLive(latest, targetId, {
        nodes,
        resources,
      }).document;
      result.nodes.find((n) => n.id === targetId)!.matrix = root.matrix;
    }
    state.commit((d) => Object.assign(d, result));
    selectNode(targetId);
    setDialog(null);
    const eased = Math.hypot(
      root.matrix[12] - place[12],
      root.matrix[14] - place[14],
    );
    setNotice(
      eased > 0.01
        ? uiText(
            "Pieza sustituida y separada {0} cm para que quepa. Puedes deshacer.",
            [Math.round(eased * 100)],
          )
        : uiText(
            "Pieza sustituida. Conserva posición y giro; usa las dimensiones del nuevo modelo. Puedes deshacer.",
          ),
    );
  };
  const useCatalogItem = async (item: CatalogItem) => {
    if (replaceId) {
      const part = await catalogNodes(item);
      await replacePart(part.nodes, part.resources);
    } else await preparePlacement(item);
  };
  /** Swap a piece in place from any view, the headset included. */
  const swapWithCatalog = async (nodeId: string, itemId: string) => {
    const item = catalogItems.find((i) => i.id === itemId);
    if (!item) return;
    const part = await catalogNodes(item);
    await replacePart(part.nodes, part.resources, nodeId);
  };
  const useCatalogKey = (key: string) => {
    if (key.startsWith("builtin:")) {
      const item = catalogItems.find((i) => i.id === key.slice(8));
      if (item)
        void run(uiText("Preparando pieza…"), () => useCatalogItem(item));
    } else {
      const a = library.find((a) => a.id === key.slice(8));
      if (a)
        void run(uiText("Preparando recurso…"), async () => {
          if (replaceId) await replacePart(a.nodes, a.resources);
          else {
            await insert(a);
            setDialog(null);
          }
        });
    }
  };
  return {
    insertionValidator,
    commitPlacement,
    useCatalogItem,
    useCatalogKey,
    swapWithCatalog,
  };
}
export type Placement = ReturnType<typeof usePlacement>;
