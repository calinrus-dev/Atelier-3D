import { refreshMeasurementPoints } from "../../../packages/document/dimensions";
import { t as uiText } from "../../../packages/i18n";
import { enablePatches, freeze, produceWithPatches, type Patch } from "immer";
import {
  nodeSchema,
  projectSchema,
  validateProject,
  type Project,
} from "../../../packages/document";

enablePatches();
import { syncArchitecture } from "../../../packages/document/architecture-model";
function equalValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = Object.keys(a),
    right = Object.keys(b);
  return (
    left.length === right.length &&
    left.every(
      (key) =>
        Object.hasOwn(b, key) &&
        equalValue(Reflect.get(a, key), Reflect.get(b, key)),
    )
  );
}
function atPath(value: unknown, path: Patch["path"]): unknown {
  for (const key of path) {
    if (!value || typeof value !== "object") return undefined;
    value = Reflect.get(value, key);
  }
  return value;
}
const localNodeFields = new Set([
  "name",
  "matrix",
  "visible",
  "published",
  "locked",
  "materials",
  "collisionMode",
  "walkable",
  "support",
  "measured",
  "referenceImage",
]);

/** Only changes without cross-document references can use local validation. */
function validateEdit(next: Project, patches: Patch[]) {
  const nodes = new Set<number>(),
    roots = new Set<"name" | "camera" | "modified">();
  for (const { path } of patches) {
    if (
      path[0] === "nodes" &&
      typeof path[1] === "number" &&
      path.length >= 3 &&
      localNodeFields.has(String(path[2]))
    ) {
      nodes.add(path[1]);
    } else if (["name", "camera", "modified"].includes(String(path[0]))) {
      roots.add(path[0] as "name" | "camera" | "modified");
    } else {
      // Topology, imports, variants, room shape, resources, scenarios and
      // deletion still need the full schema and all reference invariants.
      validateProject(next);
      return;
    }
  }
  for (const index of nodes) {
    const node = nodeSchema.parse(next.nodes[index]);
    for (const material of Object.values(node.materials))
      for (const hash of Object.values(material.maps ?? {}))
        if (!next.resources[hash])
          throw Error(uiText("Falta una textura del material"));
  }
  for (const key of roots) projectSchema.shape[key].parse(next[key]);
}

export function editDocument(current: Project, edit: (doc: Project) => void) {
  const [changed, patches] = produceWithPatches(current, (draft) => {
    // Existing domain commands may return an ID; commit's contract is mutation.
    edit(draft);
    if (draft.nodes !== current.nodes) {
      syncArchitecture(draft);
      refreshMeasurementPoints(draft);
    }
    if (
      draft.nodes !== current.nodes &&
      draft.views?.some(
        (v) => v.roomId && !draft.nodes.some((n) => n.id === v.roomId),
      )
    ) {
      for (const view of draft.views)
        if (view.roomId && !draft.nodes.some((n) => n.id === view.roomId))
          delete view.roomId;
    }
  });
  // TransformControls can submit a newly allocated but unchanged 16-number
  // matrix on pointer-up. Compare only patched branches, never two full JSONs.
  if (
    !patches.length ||
    patches.every(
      (p) => p.op === "replace" && equalValue(atPath(current, p.path), p.value),
    )
  )
    return current;
  validateEdit(changed, patches);
  return freeze({ ...changed, modified: new Date().toISOString() }, true);
}
