import { t as uiText } from "../i18n";
import { cloneData } from "./clone";
import {
  newProject,
  validateProject,
  type Project,
  type LibraryAsset,
} from "./index";
export function makeResourcePack(items: LibraryAsset[], name: string): Project {
  const doc = newProject(name);
  doc.resourcePack = { version: 1, entries: [] };
  for (const item of items) {
    const mapping = new Map(item.nodes.map((n) => [n.id, crypto.randomUUID()]));
    const nodes = cloneData(item.nodes).map((n) => ({
      ...n,
      id: mapping.get(n.id)!,
      parentId: n.parentId ? (mapping.get(n.parentId) ?? null) : null,
    }));
    doc.nodes.push(...nodes);
    Object.assign(doc.resources, item.resources);
    doc.resourcePack.entries.push({
      name: item.name,
      nodeIds: nodes.map((n) => n.id),
      category: item.category,
      tags: item.tags,
      thumbnail: item.thumbnail,
      revision: item.revision,
    });
  }
  return validateProject(doc);
}
export function unpackResources(input: unknown): LibraryAsset[] {
  const doc = validateProject(input),
    pack = doc.resourcePack;
  if (!pack) throw Error(uiText("El archivo no es un paquete de recursos"));
  const used = new Set<string>(),
    items: LibraryAsset[] = [];
  for (const entry of pack.entries) {
    const ids = new Set(entry.nodeIds);
    if (
      ids.size !== entry.nodeIds.length ||
      [...ids].some((id) => used.has(id))
    )
      throw Error(
        uiText("El paquete reutiliza identificadores entre recursos"),
      );
    const nodes = doc.nodes.filter((n) => ids.has(n.id));
    if (
      nodes.length !== ids.size ||
      nodes.some((n) => n.parentId && !ids.has(n.parentId))
    )
      throw Error(uiText("Jerarquía incompleta en el recurso"));
    ids.forEach((id) => used.add(id));
    const resources = Object.fromEntries(
      [...new Set(nodes.map((n) => n.asset))].map((hash) => [
        hash,
        doc.resources[hash],
      ]),
    );
    items.push({
      id: crypto.randomUUID(),
      revision: entry.revision,
      name: entry.name,
      category: entry.category,
      tags: entry.tags,
      thumbnail: entry.thumbnail,
      nodes,
      resources,
      scope: { kind: "all-projects" },
      favorite: false,
    });
  }
  if (used.size !== doc.nodes.length)
    throw Error(uiText("Hay nodos sin recurso asignado"));
  return items;
}
