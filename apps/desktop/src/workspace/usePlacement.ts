import { t as uiText } from "../../../../packages/i18n";
import { useMemo } from "react";
import { Matrix4, Object3D, Vector3, Quaternion } from "three";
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
import { removeNodes } from "../../../../packages/document/selection";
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
  ) => {
    if (!doc || !replaceId) return;
    const old = doc.nodes.find((n) => n.id === replaceId);
    if (!old) return;
    const roots = nodes.filter((n) => !n.parentId);
    if (roots.length !== 1)
      throw Error(
        uiText(
          "Para sustituir, guarda la selección como una única pieza o grupo.",
        ),
      );
    const next = structuredClone(doc),
      children = [...descendants(next.nodes, old.id)].filter(
        (id) => id !== old.id,
      );
    removeNodes(next, children);
    next.nodes = next.nodes.filter((n) => n.id !== old.id);
    next.options = next.options.filter((o) => o.nodeId !== old.id);
    next.selections = Object.fromEntries(
      Object.entries(next.selections).filter(([id]) =>
        next.options.some((o) => o.id === id),
      ),
    );
    const mapping = new Map(
      nodes.map((n) => [
        n.id,
        n.id === roots[0].id ? old.id : crypto.randomUUID(),
      ]),
    );
    const p = new Vector3(),
      q = new Quaternion(),
      s = new Vector3(),
      newScale = new Vector3().setFromMatrixScale(
        new Matrix4().fromArray(roots[0].matrix),
      );
    new Matrix4().fromArray(old.matrix).decompose(p, q, s);
    const replaced = nodes.map((n) => ({
      ...structuredClone(n),
      id: mapping.get(n.id)!,
      parentId: n.parentId ? mapping.get(n.parentId)! : old.parentId,
      ...(!n.parentId
        ? {
            matrix: new Matrix4().compose(p, q, newScale).toArray(),
            visible: old.visible,
            published: old.published,
          }
        : {}),
    }));
    next.nodes.push(...replaced);
    Object.assign(next.resources, resources);
    if (placementLimits) {
      const candidate = await buildScene(next, cache);
      try {
        validatePlacement(
          next,
          candidate.map,
          { [old.id]: replaced.find((n) => n.id === old.id)!.matrix },
          true,
        );
      } finally {
        candidate.dispose();
      }
    }
    state.commit((d) => Object.assign(d, next));
    selectNode(old.id);
    setDialog(null);
    setNotice(
      uiText(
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
  return { insertionValidator, commitPlacement, useCatalogItem, useCatalogKey };
}
export type Placement = ReturnType<typeof usePlacement>;
