import type { Project } from "./index";

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  // JSON documents: an absent key and an undefined one mean the same.
  const left = a as Record<string, unknown>,
    right = b as Record<string, unknown>;
  for (const key in left) if (!equal(left[key], right[key])) return false;
  for (const key in right)
    if (right[key] !== undefined && left[key] === undefined) return false;
  return true;
}
/** Validation and cloning return new objects for everything. Give back the old
 * ones wherever nothing changed: lights, sky, cameras and untouched pieces are
 * compared by identity, and each false change costs a headset a frozen frame. */
export function shareUnchanged(previous: Project, next: Project): Project {
  if (previous === next) return previous;
  const shared = { ...next } as Record<string, unknown>,
    before = previous as unknown as Record<string, unknown>;
  const known = new Map(previous.nodes.map((n) => [n.id, n]));
  const nodes = next.nodes.map((n) => {
    const old = known.get(n.id);
    return old && equal(old, n) ? old : n;
  });
  shared.nodes =
    nodes.length === previous.nodes.length &&
    nodes.every((n, i) => n === previous.nodes[i])
      ? previous.nodes
      : nodes;
  for (const key of Object.keys(next))
    if (key !== "nodes" && equal(before[key], shared[key]))
      shared[key] = before[key];
  return shared as unknown as Project;
}
