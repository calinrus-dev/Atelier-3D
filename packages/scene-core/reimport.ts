import { t as uiText } from "../i18n";
import { cloneData } from "../document/clone";
import {
  descendants,
  validateProject,
  type Project,
  type SceneNode,
} from "../document";
import { sourceInstances, linkedSubtree } from "../document/sources";
import { removeNodes } from "../document/selection";
import { Mesh } from "three";
import { AssetCache, importNodes, nodeAt } from "./index";

export type ReimportChoice = "local" | "source";
export interface ReimportConflict {
  id: string;
  node: string;
  field: "matrix" | "name" | "visible";
  local: unknown;
  source: unknown;
}
export interface ReimportPlan {
  base: string;
  rootId: string;
  oldHash: string;
  newHash: string;
  name: string;
  oldNodes: SceneNode[];
  newNodes: SceneNode[];
  matches: Record<string, string>;
  ambiguous: boolean;
  conflicts: ReimportConflict[];
  added: string[];
  removed: string[];
  instanceIds: string[];
}
const key = (n: SceneNode) =>
  n.sourceKey ? `id:${n.sourceKey}` : `path:${n.path}`;
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const fields = ["matrix", "name", "visible"] as const;
function unique(nodes: SceneNode[]) {
  const keys = new Set<string>();
  for (const n of nodes) {
    if (keys.has(key(n)))
      throw Error(
        uiText(
          "El archivo repite identificadores de origen. Corrígelos antes de actualizar.",
        ),
      );
    keys.add(key(n));
  }
}
function subtree(nodes: SceneNode[], path: string) {
  const root = nodes.find((n) => n.path === path);
  if (!root)
    throw Error(uiText("No se encuentra la raíz del modelo en el archivo."));
  const ids = descendants(nodes, root.id);
  return nodes.filter((n) => ids.has(n.id));
}
function revisionIndex(nodes: SceneNode[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const byPath = new Map(nodes.map((n) => [n.path, n]));
  const partCounts = new Map<string, number>();
  const ifcContainers = new Set<string>();
  for (const n of nodes) {
    if (n.parentId && byId.get(n.parentId)?.sourceInfo?.format === "ifc")
      partCounts.set(n.parentId, (partCounts.get(n.parentId) ?? 0) + 1);
    if (n.sourceInfo?.format === "ifc") {
      let parent = n.parentId;
      while (parent && !ifcContainers.has(parent)) {
        ifcContainers.add(parent);
        parent = byId.get(parent)?.parentId ?? null;
      }
    }
  }
  return { byId, byPath, partCounts, ifcContainers };
}
export async function prepareReimport(
  doc: Project,
  rootId: string,
  newHash: string,
  name: string,
  cache: AssetCache,
  all: boolean,
): Promise<ReimportPlan> {
  const root = doc.nodes.find((n) => n.id === rootId),
    binding = root?.sourceBinding;
  if (!root || !binding) throw Error(uiText("Origen no vinculado"));
  const [oldAsset, newAsset] = await Promise.all([
    cache.get(binding.revision),
    cache.get(newHash),
  ]);
  const oldNodes = subtree(
      importNodes(oldAsset.root, binding.revision),
      binding.rootPath,
    ),
    fresh = importNodes(newAsset.root, newHash);
  const newRoot = oldNodes[0].sourceKey
    ? fresh.find((n) => n.sourceKey === oldNodes[0].sourceKey)
    : fresh.find((n) => n.path === binding.rootPath);
  if (!newRoot)
    throw Error(
      uiText(
        "La nueva fuente no conserva la raíz vinculada. Importa como un recurso nuevo o conserva su identificador en el exportador.",
      ),
    );
  const newNodes = subtree(fresh, newRoot.path);
  unique(oldNodes);
  unique(newNodes);
  const matches: Record<string, string> = {},
    newByKey = new Map(newNodes.map((n) => [key(n), n])),
    oldKeys = new Set(oldNodes.map(key)),
    oldTree = revisionIndex(oldNodes),
    newTree = revisionIndex(newNodes),
    matchedNodes = new Map<string, SceneNode>();
  const topologyStable =
    oldNodes.length === newNodes.length &&
    oldNodes.every((n) => {
      const next = newTree.byPath.get(n.path);
      return next && n.name === next.name && n.sourceKind === next.sourceKind;
    });
  const repeatedNames = new Set(
    oldNodes
      .filter((n) =>
        oldNodes.some(
          (p) =>
            p.id !== n.id && p.name === n.name && p.parentId === n.parentId,
        ),
      )
      .map((n) => n.name),
  );
  let ambiguous = false;
  for (const old of oldNodes) {
    let next = newByKey.get(key(old));
    const parent = old.parentId && oldTree.byId.get(old.parentId);
    if (old.sourceInfo?.format === "ifc") {
      // Old portable projects only recorded the STEP line. It can change or
      // be reused; a name or path alone needs the user's explicit review.
      next ??= newTree.byPath.get(old.path);
      if (next?.sourceInfo?.format !== "ifc") continue;
      if (!old.sourceKey || !next.sourceKey) {
        if (next.sourceKey && oldKeys.has(key(next))) continue;
        ambiguous = true;
      } else if (old.sourceKey !== next.sourceKey) continue;
    } else if (parent && parent.sourceInfo?.format === "ifc") {
      // Converted geometry belongs to its IFC element. A part at the old
      // absolute path can now belong to a completely different element.
      const owner = matchedNodes.get(parent.id);
      if (!owner) continue;
      if (!old.sourceKey) {
        const index = old.path.slice(old.path.lastIndexOf("/") + 1);
        next = newTree.byPath.get(
          owner.path ? `${owner.path}/${index}` : index,
        );
      }
      if (!next || next.parentId !== owner.id) continue;
      if (
        !old.sourceKey &&
        (oldTree.partCounts.get(parent.id) !== 1 ||
          newTree.partCounts.get(owner.id) !== 1)
      )
        ambiguous = true;
    } else if (
      next?.sourceInfo?.format === "ifc" ||
      (next?.parentId &&
        newTree.byId.get(next.parentId)?.sourceInfo?.format === "ifc")
    ) {
      continue;
    } else if (
      next &&
      !old.sourceKey &&
      (!topologyStable || repeatedNames.has(old.name))
    ) {
      // The generated scene/file wrappers are containers, not IFC elements.
      if (
        !oldTree.ifcContainers.has(old.id) ||
        !newTree.ifcContainers.has(next.id)
      )
        ambiguous = true;
    }
    if (!next) continue;
    matchedNodes.set(old.id, next);
    matches[key(old)] = key(next);
  }
  if (!matchedNodes.has(oldNodes[0].id))
    throw Error(
      uiText(
        "La nueva fuente no conserva la raíz vinculada. Importa como un recurso nuevo o conserva su identificador en el exportador.",
      ),
    );
  const instances = all ? sourceInstances(doc, root) : [root],
    conflicts: ReimportConflict[] = [];
  for (const instance of instances) {
    if (instance.sourceBinding!.revision !== binding.revision)
      throw Error(
        uiText(
          "Las instancias vinculadas tienen revisiones distintas. Haz única la instancia o actualiza cada revisión por separado.",
        ),
      );
    const locals = linkedSubtree(doc, instance).filter(
      (n) => n.asset === binding.revision,
    );
    unique(locals);
    for (const local of locals) {
      const old = oldNodes.find((n) => key(n) === key(local)),
        next = old && newByKey.get(matches[key(old)]);
      if (!old || !next) continue;
      const object = nodeAt(newAsset.root, next.path),
        slots =
          object instanceof Mesh
            ? Array.isArray(object.material)
              ? object.material.length
              : 1
            : 0;
      if (
        [
          ...Object.keys(local.materials).map(Number),
          ...doc.options
            .filter(
              (o) =>
                o.nodeId === local.id &&
                o.kind !== "visibility" &&
                o.kind !== "model",
            )
            .map((o) => o.slot),
        ].some((slot) => slot >= slots)
      )
        throw Error(
          uiText(
            "El nuevo archivo ya no contiene un material editado de «{0}». Reasigna sus acabados y variantes antes de actualizar.",
            [local.name],
          ),
        );
      for (const field of fields) {
        if (field === "matrix" && local.id === instance.id) continue;
        if (
          !equal(local[field], old[field]) &&
          !equal(next[field], old[field]) &&
          !equal(local[field], next[field])
        )
          conflicts.push({
            id: `${local.id}:${field}`,
            node: local.name,
            field,
            local: local[field],
            source: next[field],
          });
      }
    }
  }
  return {
    base: JSON.stringify(doc),
    rootId,
    oldHash: binding.revision,
    newHash,
    name,
    oldNodes,
    newNodes,
    matches,
    ambiguous,
    conflicts,
    added: newNodes
      .filter((n) => !Object.values(matches).includes(key(n)))
      .map((n) => n.name),
    removed: oldNodes.filter((n) => !matches[key(n)]).map((n) => n.name),
    instanceIds: instances.map((n) => n.id),
  };
}
export function applyReimport(
  doc: Project,
  plan: ReimportPlan,
  choices: Record<string, ReimportChoice>,
  settings: { acceptPaths: boolean; removeMissing: boolean; bytes: number },
): Project {
  if (JSON.stringify(doc) !== plan.base)
    throw Error(
      uiText(
        "El proyecto cambió durante la revisión. Vuelve a comparar el archivo.",
      ),
    );
  if (plan.ambiguous && !settings.acceptPaths)
    throw Error(
      uiText(
        "Revisa la correspondencia por jerarquía: el archivo no conserva identificadores estables.",
      ),
    );
  for (const c of plan.conflicts)
    if (!choices[c.id])
      throw Error(uiText("Resuelve los cambios simultáneos antes de aplicar."));
  const result = cloneData(doc);
  result.resources[plan.newHash] = {
    ...result.resources[plan.oldHash],
    name: plan.name,
    bytes: settings.bytes,
  };
  const oldByKey = new Map(plan.oldNodes.map((n) => [key(n), n])),
    newByKey = new Map(plan.newNodes.map((n) => [key(n), n]));
  for (const id of plan.instanceIds) {
    const root = result.nodes.find((n) => n.id === id)!,
      locals = linkedSubtree(result, root).filter(
        (n) => n.asset === plan.oldHash,
      ),
      localByKey = new Map(locals.map((n) => [key(n), n]));
    const mapped = new Map<string, string>();
    for (const old of plan.oldNodes) {
      const local = localByKey.get(key(old)),
        nextKey = plan.matches[key(old)];
      if (local && nextKey) mapped.set(newByKey.get(nextKey)!.id, local.id);
    }
    for (const n of plan.newNodes)
      if (!mapped.has(n.id)) mapped.set(n.id, crypto.randomUUID());
    const missing = locals.filter(
      (n) => oldByKey.has(key(n)) && !plan.matches[key(n)],
    );
    // Keep detached content at its current hierarchy unless removal was explicitly chosen.
    if (settings.removeMissing) {
      const lost = new Set(missing.map((n) => n.id));
      for (const n of locals) {
        const nextKey = plan.matches[key(n)];
        if (!nextKey) continue;
        const next = newByKey.get(nextKey)!;
        if (n.id !== root.id)
          n.parentId = mapped.get(next.parentId!) ?? root.id;
      }
      removeNodes(result, [...lost]);
    }
    for (const n of plan.newNodes) {
      const nodeId = mapped.get(n.id)!,
        local = result.nodes.find((p) => p.id === nodeId),
        old = plan.oldNodes.find((p) => plan.matches[key(p)] === key(n));
      if (local) {
        for (const field of fields) {
          if (field === "matrix" && local.id === root.id) continue;
          const resolution = choices[`${local.id}:${field}`];
          if (
            resolution === "source" ||
            (old && equal(local[field], old[field]))
          )
            (local as unknown as Record<string, unknown>)[field] = cloneData(
              n[field],
            );
        }
        local.asset = plan.newHash;
        local.path = n.path;
        local.sourceKey = n.sourceKey;
        local.sourceKind = n.sourceKind;
        local.sourceNode = n.sourceNode;
        local.sourceInfo = n.sourceInfo;
        if (local.id !== root.id)
          local.parentId = mapped.get(n.parentId!) ?? root.id;
      } else
        result.nodes.push({
          ...cloneData(n),
          id: nodeId,
          parentId: mapped.get(n.parentId!) ?? root.id,
        });
    }
    root.sourceBinding = {
      ...root.sourceBinding!,
      revision: plan.newHash,
      name: plan.name,
      rootPath: plan.newNodes[0].path,
    };
    if (
      plan.instanceIds.length === 1 &&
      sourceInstances(
        doc,
        doc.nodes.find((n) => n.id === plan.rootId)!,
      ).length > 1
    )
      root.sourceBinding.definitionId = crypto.randomUUID();
  }
  return validateProject(result);
}
