import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { validateProject } from "../packages/document/index";

// Read the original without modifying it; QA only edits a separate project.
const source = path.join(
  process.env.APPDATA!,
  "local.atelier3d.desktop/projects/267d042b-a433-4e2e-b908-f48368bfe6df.json",
);
const document = validateProject(JSON.parse(await readFile(source, "utf8")));
const root = document.nodes.find((n) => n.parentId === null && n.path === "");
if (!root) throw Error("No se encuentra la raíz original de la demo");
const kept = new Set([root.id]);
let previous = -1;
while (previous !== kept.size) {
  previous = kept.size;
  for (const n of document.nodes)
    if (n.parentId && kept.has(n.parentId)) kept.add(n.id);
}
document.nodes = document.nodes.filter((n) => kept.has(n.id));
document.id = "qa-navigation";
document.name = "Salón Serena · Demo verificada";
document.modified = new Date().toISOString();
validateProject(document);
await writeFile(
  "examples/demo-project.json",
  JSON.stringify(document, null, 2),
);
console.log({
  nodes: document.nodes.length,
  options: document.options.length,
  snapshots: document.snapshots.length,
});
