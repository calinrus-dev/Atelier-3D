import type { SceneNode } from "./index";

/** Imported graphs remain intact; these are presentation-only classifications. */
export function architectureIds(nodes: SceneNode[]) {
  const ids = new Set(
    nodes
      .filter(
        (n) =>
          n.surfaceRole ||
          (!n.catalogId && n.name.toLocaleLowerCase() === "arquitectura"),
      )
      .map((n) => n.id),
  );
  for (let changed = true; changed;) {
    changed = false;
    for (const n of nodes)
      if (n.parentId && ids.has(n.parentId) && !ids.has(n.id)) {
        ids.add(n.id);
        changed = true;
      }
  }
  return ids;
}

export function roomRoots(nodes: SceneNode[]) {
  const explicit = nodes.filter((n) => n.roomConfig);
  return [
    ...explicit,
    ...nodes
      .filter(
        (n) =>
          !n.roomConfig &&
          !n.parentId &&
          !n.catalogId &&
          !n.surfaceRole &&
          (!explicit.length || n.collisionMode === "surface" || n.walkable),
      )
      .map((root) => {
        const children = nodes.filter((n) => n.parentId === root.id);
        return children.length === 1 &&
          nodes.some((n) => n.parentId === children[0].id)
          ? children[0]
          : root;
      }),
  ];
}

export function containingRoom(
  nodes: SceneNode[],
  id: string | null,
  rooms = roomRoots(nodes),
) {
  let node = nodes.find((n) => n.id === id);
  while (node) {
    if (rooms.some((r) => r.id === node!.id)) return node;
    node = nodes.find((n) => n.id === node!.parentId);
  }
  return undefined;
}

export function furnitureSelection(nodes: SceneNode[], id: string | null) {
  if (id && architectureIds(nodes).has(id)) return id;
  const rooms = roomRoots(nodes);
  let node = nodes.find((n) => n.id === id);
  while (node) {
    if (node.catalogId) return node.id;
    // The manager already presents direct children of a room as complete pieces.
    // Preserve the imported graph; detailed parts remain selectable in its tree.
    if (rooms.some((r) => r.id === node!.parentId)) return node.id;
    node = nodes.find((n) => n.id === node!.parentId);
  }
  return id;
}
