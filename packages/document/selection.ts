import { cloneData } from "./clone";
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
  if (doc.lights)
    doc.lights = doc.lights.filter((l) => !l.roomId || !removed.has(l.roomId));
  if (doc.views)
    doc.views = doc.views.map((v) =>
      v.roomId && removed.has(v.roomId) ? { ...v, roomId: undefined } : v,
    );
  doc.nodes = doc.nodes.filter((n) => !removed.has(n.id));
  if (doc.zones)
    doc.zones = doc.zones
      .map((z) => ({
        ...z,
        roomIds: z.roomIds.filter((id) => !removed.has(id)),
      }))
      .filter((z) => z.roomIds.length);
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
  for (const shot of doc.film?.shots ?? [])
    shot.events = shot.events?.filter((e) =>
      e.kind === "behavior"
        ? !removed.has(e.nodeId)
        : e.kind === "light"
          ? doc.lights?.some((l) => l.id === e.lightId)
          : doc.options.some((o) => o.id === e.optionId),
    );
  for (const id of Object.keys(doc.selections))
    if (!doc.options.some((o) => o.id === id)) delete doc.selections[id];
}
/** Copy a whole subtree while remapping internal alternatives and preserving external references. */
export function duplicateNodes(
  doc: Project,
  ids: readonly string[],
  matrices: Record<string, number[]> = {},
  idsBySource?: Map<string, string>,
) {
  const roots = selectionRoots(doc.nodes, ids),
    selected = new Set(roots.flatMap((n) => [...descendants(doc.nodes, n.id)]));
  const mapping =
    idsBySource ??
    new Map([...selected].map((id) => [id, crypto.randomUUID()]));
  const openingIds = new Map<string, string>(),
    wallIds = new Map<string, string>(),
    linkIds = new Map<string, string>();
  for (const n of doc.nodes.filter((n) => selected.has(n.id) && n.roomConfig)) {
    for (const o of n.roomConfig!.openings ?? []) {
      openingIds.set(n.id + "/" + o.id, crypto.randomUUID());
      if (o.link && !linkIds.has(o.link))
        linkIds.set(o.link, crypto.randomUUID());
    }
    for (const w of n.roomConfig!.wallRefs ?? [])
      wallIds.set(n.id + "/" + w.id, crypto.randomUUID());
  }
  const copies = doc.nodes
    .filter((n) => selected.has(n.id))
    .map((n) => {
      const copy = {
        ...cloneData(n),
        id: mapping.get(n.id)!,
        parentId: n.parentId ? (mapping.get(n.parentId) ?? n.parentId) : null,
        matrix: matrices[n.id] ?? [...n.matrix],
        name: roots.some((r) => r.id === n.id) ? n.name + " · copia" : n.name,
      };
      if (copy.doorOpening && n.parentId)
        copy.doorOpening =
          openingIds.get(n.parentId + "/" + copy.doorOpening) ??
          copy.doorOpening;
      if (copy.roomConfig) {
        copy.roomConfig.wallRefs = copy.roomConfig.wallRefs?.map((w) => ({
          ...w,
          id: wallIds.get(n.id + "/" + w.id)!,
        }));
        copy.roomConfig.openings = copy.roomConfig.openings?.map((o) => {
          const linked =
            o.link &&
            doc.nodes.filter(
              (r) =>
                selected.has(r.id) &&
                r.roomConfig?.openings?.some((p) => p.link === o.link),
            ).length > 1;
          return {
            ...o,
            id: openingIds.get(n.id + "/" + o.id)!,
            wall: wallIds.get(n.id + "/" + o.wall) ?? o.wall,
            link: linked ? linkIds.get(o.link!) : undefined,
            owner: linked ? o.owner : undefined,
          };
        });
      }
      return copy;
    });
  for (const o of [...doc.options].filter((o) => selected.has(o.nodeId))) {
    const copy = cloneData(o);
    copy.id = crypto.randomUUID();
    copy.nodeId = mapping.get(o.nodeId)!;
    for (const v of copy.values) {
      if (v.showNodes)
        v.showNodes = v.showNodes.map((id) => mapping.get(id) ?? id);
      if (v.hideNodes)
        v.hideNodes = v.hideNodes.map((id) => mapping.get(id) ?? id);
    }
    doc.options.push(copy);
    doc.selections[copy.id] = doc.selections[o.id] ?? o.initial;
  }
  const lightMapping = new Map(
    (doc.lights ?? [])
      .filter((l) => l.roomId && selected.has(l.roomId))
      .map((l) => [l.id, crypto.randomUUID()]),
  );
  for (const n of copies)
    if (n.behavior?.lightId && lightMapping.has(n.behavior.lightId))
      n.behavior.lightId = lightMapping.get(n.behavior.lightId);
  if (doc.lights)
    doc.lights.push(
      ...doc.lights
        .filter((l) => l.roomId && selected.has(l.roomId))
        .map((l) => ({
          ...cloneData(l),
          id: lightMapping.get(l.id)!,
          roomId: mapping.get(l.roomId!)!,
        })),
    );
  doc.nodes.push(...copies);
  return roots.map((r) => mapping.get(r.id)!);
}
