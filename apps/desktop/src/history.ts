import type { Project } from "../../../packages/document";
const sizes = new WeakMap<object, number>();
function memorySize(value: unknown): number {
  if (typeof value === "string") return 24 + value.length * 2;
  if (!value || typeof value !== "object") return 8;
  const cached = sizes.get(value);
  if (cached !== undefined) return cached;
  let bytes = 32;
  for (const [key, child] of Object.entries(value))
    bytes += 16 + key.length * 2 + memorySize(child);
  sizes.set(value, bytes);
  return bytes;
}
/** Conservative document-memory budget. Shared immutable branches are measured
 * once; no JSON serialization on edit. Counting shared memory again per revision
 * can trim earlier than necessary, but never defeats the history budget. */
export function boundedHistory(items: Project[], budget = 64 * 1024 * 1024) {
  const kept: Project[] = [];
  let bytes = 0;
  for (let i = items.length - 1; i >= 0 && kept.length < 80; i--) {
    const doc = items[i];
    const size = memorySize(doc);
    if (kept.length && bytes + size > budget) break;
    kept.push(doc);
    bytes += size;
  }
  return kept.reverse();
}
