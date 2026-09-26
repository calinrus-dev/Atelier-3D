import { t as uiText } from "../../../../packages/i18n";
import { descendants } from "../../../../packages/document";
import { TransformSession } from "../../../../packages/scene-core/transform";
import { Matrix4, Box3, Vector3 } from "three";
import { buildScene } from "../../../../packages/scene-core";
import { validatePlacement } from "../../../../packages/scene-core/constraints";
import { duplicateNodes } from "../../../../packages/document/selection";
import {
  removeNodes,
  transformLocked,
} from "../../../../packages/document/selection";
import { cache } from "./scene-cache";
import type { EditorSession } from "./useEditorSession";
import type { Selection } from "./useSelection";
import type { Feedback } from "./useFeedback";
import type { PlacementDraft } from "./usePlacementDraft";
import type { NavigationState } from "./useNavigationState";
import type { RoomDraft } from "./useRoomDraft";
import type { Transforms } from "./useTransforms";
import type { WorkspaceLayout } from "./useWorkspaceLayout";

type Input = Pick<EditorSession, "doc" | "state" | "built"> &
  Pick<
    Selection,
    "selected" | "selectedRoots" | "selectedObjects" | "selectionObject"
  > &
  Pick<Feedback, "run"> &
  Pick<PlacementDraft, "placementLimits"> &
  Pick<NavigationState, "setIsolated"> &
  Pick<RoomDraft, "renaming" | "setRenaming" | "setActiveRoomId"> &
  Pick<Transforms, "updateNode"> &
  Pick<WorkspaceLayout, "setExpanded">;

export function useObjectCommands(props: Input) {
  const {
    doc,
    state,
    built,
    selected,
    selectedRoots,
    selectedObjects,
    selectionObject,
    run,
    placementLimits,
    setIsolated,
    renaming,
    setRenaming,
    setActiveRoomId,
    updateNode,
    setExpanded,
  } = props;
  const duplicate = () => {
    if (!doc || !selected) return;
    void run(uiText("Duplicando selección…"), async () => {
      const roots = new Set(selectedRoots.map((n) => n.id));
      const ids = new Set(
        selectedRoots.flatMap((n) => [...descendants(doc.nodes, n.id)]),
      );
      const mapping = new Map([...ids].map((id) => [id, crypto.randomUUID()]));
      const offset = new TransformSession(selectedObjects, new Matrix4());
      offset.preview(
        new Matrix4().makeTranslation(
          selected.roomConfig ? selected.roomConfig.width + 1 : 0.35,
          0,
          0,
        ),
      );
      const shifted = offset.result();
      offset.restore();
      const copies = doc.nodes
        .filter((n) => ids.has(n.id))
        .map((n) => ({
          ...structuredClone(n),
          id: mapping.get(n.id)!,
          parentId: n.parentId ? (mapping.get(n.parentId) ?? n.parentId) : null,
          name: roots.has(n.id) ? `${n.name} · copia` : n.name,
          matrix: roots.has(n.id) ? (shifted[n.id] ?? n.matrix) : [...n.matrix],
        }));
      if (placementLimits && !selectedRoots.some((n) => n.roomConfig)) {
        const next = { ...doc, nodes: [...doc.nodes, ...copies] },
          candidate = await buildScene(next, cache),
          size = selectionObject
            ? new Box3().setFromObject(selectionObject).getSize(new Vector3())
            : new Vector3(1, 1, 1);
        let found = false;
        try {
          for (const [x, z] of [
            [0.35, 0],
            [size.x + 0.15, 0],
            [-size.x - 0.15, 0],
            [0, size.z + 0.15],
            [0, -size.z - 0.15],
            ...Array.from({ length: 36 }, (_, i) => [
              Math.cos((i * Math.PI) / 6) * (Math.floor(i / 12) + 1) * 0.8,
              Math.sin((i * Math.PI) / 6) * (Math.floor(i / 12) + 1) * 0.8,
            ]),
          ]) {
            offset.preview(new Matrix4().makeTranslation(x, 0, z));
            const moved = offset.result();
            offset.restore();
            for (const id of roots)
              copies.find((n) => n.id === mapping.get(id))!.matrix = moved[id];
            try {
              validatePlacement(
                next,
                candidate.map,
                Object.fromEntries(
                  copies
                    .filter((n) =>
                      [...roots].some((id) => mapping.get(id) === n.id),
                    )
                    .map((n) => [n.id, n.matrix]),
                ),
                true,
              );
              found = true;
              break;
            } catch {
              /* Try another nearby free position. */
            }
          }
          if (!found)
            throw Error(
              uiText(
                "No se encontró un hueco cercano para la copia. Libera espacio o elige otra ubicación.",
              ),
            );
        } finally {
          candidate.dispose();
          offset.restore();
        }
      }
      state.commit((d) => {
        duplicateNodes(
          d,
          [...roots],
          Object.fromEntries(
            [...roots].map((id) => [
              id,
              copies.find((n) => n.id === mapping.get(id))!.matrix,
            ]),
          ),
          mapping,
        );
      });
      state.selectMany([...roots].map((id) => mapping.get(id)!));
    });
  };
  const removeSelection = () => {
    if (!doc || !selected) return;
    state.commit((d) => removeNodes(d, state.selection));
    state.select(null);
    setIsolated(null);
  };
  const finishRename = () => {
    if (renaming?.value.trim())
      updateNode(renaming.id, (n) => {
        n.name = renaming.value.trim().slice(0, 160);
      });
    setRenaming(null);
  };
  const moveToRoom = async (id: string, roomId: string) => {
    if (!doc || !built || id === roomId) return;
    const source = doc.nodes.find((n) => n.id === id),
      room = doc.nodes.find((n) => n.id === roomId);
    if (
      !source ||
      !room?.roomConfig ||
      source.roomConfig ||
      source.surfaceRole ||
      transformLocked(doc.nodes, id) ||
      transformLocked(doc.nodes, roomId)
    )
      throw Error(
        uiText("Selecciona una pieza desbloqueada y una estancia disponible"),
      );
    if (source.parentId === roomId) return;
    const next = structuredClone(doc),
      node = next.nodes.find((n) => n.id === id)!;
    const object = built.map.get(id)!,
      parent = built.map.get(roomId)!;
    node.parentId = roomId;
    const matrix = parent.matrixWorld
      .clone()
      .invert()
      .multiply(object.matrixWorld);
    const bounds = new Box3().setFromObject(object),
      offset = object.getWorldPosition(new Vector3()).y - bounds.min.y;
    matrix.setPosition(0, offset, 0);
    node.matrix = matrix.toArray();
    const candidate = await buildScene(next, cache);
    let found = false;
    try {
      for (const [x, z] of [
        [0, 0],
        ...Array.from({ length: 80 }, (_, i) => [
          Math.cos((i * Math.PI) / 8) * (0.35 + Math.floor(i / 16) * 0.4),
          Math.sin((i * Math.PI) / 8) * (0.35 + Math.floor(i / 16) * 0.4),
        ]),
      ]) {
        node.matrix[12] = x;
        node.matrix[14] = z;
        try {
          if (placementLimits)
            validatePlacement(next, candidate.map, { [id]: node.matrix }, true);
          found = true;
          break;
        } catch {
          /* Search nearby unoccupied positions. */
        }
      }
      if (!found)
        throw Error(
          uiText(
            "No hay un hueco libre para esta pieza en la estancia. Revisa sus medidas y el espacio disponible.",
          ),
        );
      state.commit((d) => {
        const n = d.nodes.find((n) => n.id === id)!;
        n.parentId = roomId;
        n.matrix = [...node.matrix];
      });
      setActiveRoomId(roomId);
      setExpanded((e) => ({ ...e, [roomId]: true }));
      state.select(id);
    } finally {
      candidate.dispose();
    }
  };
  return { duplicate, removeSelection, finishRename, moveToRoom };
}
export type ObjectCommands = ReturnType<typeof useObjectCommands>;
