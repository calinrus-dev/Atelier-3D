import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
const files = {};
async function visit(dir, prefix = "") {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix + entry.name;
    if (entry.isDirectory()) await visit(path.join(dir, entry.name), rel + "/");
    else
      files[rel] = (await readFile(path.join(dir, entry.name))).toString(
        "base64",
      );
  }
}
await visit("dist/viewer");
await mkdir("apps/desktop/src-tauri/resources", { recursive: true });
await writeFile(
  "apps/desktop/src-tauri/resources/viewer.json",
  JSON.stringify(files),
);
