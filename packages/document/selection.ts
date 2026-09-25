import { descendants, type Project, type SceneNode } from "./index";

/** A selected parent already carries its descendants through the transform. */
export function selectionRoots(nodes: SceneNode[], ids: readonly string[]) {
  const selected = new Set(ids);
  const index = new Map(nodes.map((n) => [n.id, n]));
  return nodes.filter((n) => {
    if (!selected.has(n.id)) return false;
    let parent = n.parentId;
    while (parent) {
      if (selected.has(parent)) return false;
      parent = index.get(parent)?.parentId ?? null;
    }
    return true;
  });
}
export function transformLocked(nodes: SceneNode[], id: string) {
  const index = new Map(nodes.map((n) => [n.id, n]));
  let node = index.get(id);
  while (node) {
    if (node.locked) return true;
    node = node.parentId ? index.get(node.parentId) : undefined;
  }
  return false;
}
export function removeNodes(doc: Project, ids: readonly string[]) {
  const removed = new Set(
    selectionRoots(doc.nodes, ids).flatMap((n) => [
      ...descendants(doc.nodes, n.id),
    ]),
  );
  if (doc.lights) doc.lights = doc.lights.filter(l => !l.roomId || !removed.has(l.roomId));
  doc.nodes = doc.nodes.filter((n) => !removed.has(n.id));
  if (doc.film)
    doc.film.shots = doc.film.shots.filter(
      (s) => !s.targetId || !removed.has(s.targetId),
    );
  doc.options = doc.options.filter(
    (o) =>
      !removed.has(o.nodeId) &&
      !o.values.some((v) =>
        [...(v.showNodes ?? []), ...(v.hideNodes ?? [])].some((id) =>
          removed.has(id),
        ),
      ),
  );
  for (const id of Object.keys(doc.selections))
    if (!doc.options.some((o) => o.id === id)) delete doc.selections[id];
}
