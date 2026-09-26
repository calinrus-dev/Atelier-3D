import type { Project } from "../../../packages/document";
const sizes = new WeakMap<Project, number>();
/** Approximate UTF-16 document memory; GPU resources never enter this history. */
export function boundedHistory(items: Project[], budget = 64 * 1024 * 1024) {
  const kept: Project[] = [];
  let bytes = 0;
  for (let i = items.length - 1; i >= 0 && kept.length < 80; i--) {
    const doc = items[i];
    let size = sizes.get(doc);
    if (size === undefined) {
      size = JSON.stringify(doc).length * 2;
      sizes.set(doc, size);
    }
    if (kept.length && bytes + size > budget) break;
    kept.push(doc);
    bytes += size;
  }
  return kept.reverse();
}
