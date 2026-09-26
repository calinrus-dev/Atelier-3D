import type { SceneNode } from "./index";
const normalized = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();

export function filterTree(
  nodes: SceneNode[],
  query: string,
  selection: string[],
  hidden: Set<string>,
) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const parents = new Set<string>(),
    kept = new Set<string>();
  const needle = normalized(query.trim());
  let matches = 0;
  const reveal = (id: string) => {
    const visited = new Set<string>();
    let node = byId.get(id);
    while (node && !visited.has(node.id)) {
      visited.add(node.id);
      kept.add(node.id);
      if (node.parentId) parents.add(node.parentId);
      node = node.parentId ? byId.get(node.parentId) : undefined;
    }
  };
  for (const node of nodes) {
    if (
      !hidden.has(node.id) &&
      (!needle || normalized(node.name).includes(needle))
    ) {
      matches++;
      if (needle) reveal(node.id);
      else kept.add(node.id);
    }
  }
  selection.forEach(reveal);
  const children = new Map<string | null, SceneNode[]>();
  for (const n of nodes)
    if (kept.has(n.id) && !hidden.has(n.id)) {
      const siblings = children.get(n.parentId) ?? [];
      siblings.push(n);
      children.set(n.parentId, siblings);
    }
  return { children, parents, matches, filtered: !!needle };
}
