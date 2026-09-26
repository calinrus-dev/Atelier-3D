import { useMemo } from "react";
import {
  roomRoots,
  architectureIds,
  containingRoom,
} from "../../../../packages/document/organization";
import {
  selectionRoots,
  transformLocked,
} from "../../../../packages/document/selection";
import { selectionCenter } from "../../../../packages/scene-core/transform";
import { extractWorld } from "../../../../packages/scene-core";
import { Mesh, MeshStandardMaterial } from "three";
import type { EditorSession } from "./useEditorSession";
import type { RoomDraft } from "./useRoomDraft";
import type { NavigationState } from "./useNavigationState";

type Input = Pick<EditorSession, "doc" | "state" | "built"> &
  Pick<RoomDraft, "activeRoomId"> &
  Pick<NavigationState, "slot">;

export function useSelection(props: Input) {
  const { doc, state, built, activeRoomId, slot } = props;
  const selected = doc?.nodes.find((n) => n.id === state.selected);
  const rooms = useMemo(() => roomRoots(doc?.nodes ?? []), [doc]);
  const hiddenArchitecture = useMemo(
    () => architectureIds(doc?.nodes ?? []),
    [doc],
  );
  const activeRoom =
    containingRoom(doc?.nodes ?? [], state.selected, rooms) ??
    rooms.find((r) => r.id === activeRoomId) ??
    rooms[0];
  const sceneContext = !selected || rooms.some((r) => r.id === selected.id);
  const roomSurfaces =
    doc?.nodes.filter(
      (n) =>
        hiddenArchitecture.has(n.id) &&
        (!activeRoom ||
          containingRoom(doc.nodes, n.id, rooms)?.id === activeRoom.id) &&
        !doc.nodes.some((c) => c.parentId === n.id),
    ) ?? [];
  const selectedRoots = useMemo(
    () => (doc ? selectionRoots(doc.nodes, state.selection) : []),
    [doc, state.selection],
  );
  const selectedObjects = useMemo(
    () =>
      selectedRoots.flatMap((n) => {
        const o = built?.map.get(n.id);
        return o ? [o] : [];
      }),
    [selectedRoots, built],
  );
  const multiple = state.selection.length > 1;
  const selectionLocked =
    !!doc && selectedRoots.some((n) => transformLocked(doc.nodes, n.id));
  const selectionPivot = useMemo(
    () => selectionCenter(selectedObjects),
    [selectedObjects],
  );
  const object = selected ? built?.map.get(selected.id) : undefined;
  const selectionObject = useMemo(
    () =>
      multiple && built
        ? extractWorld(built.group, new Set(state.selection))
        : object,
    [multiple, built, state.selection, object],
  );
  const isMesh = object instanceof Mesh;
  const materials = isMesh
    ? Array.isArray(object.material)
      ? object.material
      : [object.material]
    : [];
  const activeMaterial = materials[slot];
  const material =
    activeMaterial instanceof MeshStandardMaterial ? activeMaterial : undefined;
  return {
    selected,
    rooms,
    hiddenArchitecture,
    activeRoom,
    sceneContext,
    roomSurfaces,
    selectedRoots,
    selectedObjects,
    multiple,
    selectionLocked,
    selectionPivot,
    object,
    selectionObject,
    isMesh,
    materials,
    material,
  };
}
export type Selection = ReturnType<typeof useSelection>;
