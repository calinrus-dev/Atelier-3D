import { t as uiText } from "../i18n";
import { descendants, type Project, type SceneNode } from "./index";
export function bindSource(nodes: SceneNode[], name: string) {
  for (const root of nodes.filter((n) => !n.parentId))
    root.sourceBinding = {
      definitionId:
        root.path.length < 100
          ? `asset:${root.asset}:${root.path}`
          : crypto.randomUUID(),
      revision: root.asset,
      name: name.slice(0, 180),
      rootPath: root.path,
      units: "m",
      up: "Y",
    };
}
export function sourceRoot(doc: Project, id: string) {
  const index = new Map(doc.nodes.map((n) => [n.id, n]));
  let node = index.get(id);
  while (node) {
    if (node.sourceBinding) return node;
    node = node.parentId ? index.get(node.parentId) : undefined;
  }
}
export function sourceInstances(doc: Project, root: SceneNode) {
  return doc.nodes.filter(
    (n) =>
      n.sourceBinding?.definitionId === root.sourceBinding?.definitionId &&
      n.sourceBinding,
  );
}
export function makeSourceUnique(doc: Project, id: string) {
  const root = sourceRoot(doc, id);
  if (!root?.sourceBinding)
    throw Error(uiText("Este objeto no tiene un archivo de origen vinculado."));
  root.sourceBinding.definitionId = crypto.randomUUID();
}
export function linkedSubtree(doc: Project, root: SceneNode) {
  const ids = descendants(doc.nodes, root.id);
  return doc.nodes.filter((n) => ids.has(n.id));
}
