import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
const forbidden =
  /(?:^|\/)(?:qa\.html|.*\.map|.*\.md|.*\.pfx|.*\.p12|.*\.atelier-license|issuer-key\.dpapi|license_manager\.html|.*license-manager.*\.exe)$/i;
let files = 0;
async function inspect(dir, prefix = "") {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const relative = prefix + entry.name,
      full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await inspect(full, relative + "/");
      continue;
    }
    if (forbidden.test(relative))
      throw Error("Archivo interno en producción: " + relative);
    if (
      entry.name.endsWith(".js") &&
      (await readFile(full, "utf8")).includes("atelierAutomation")
    )
      throw Error("La API de desarrollo sigue expuesta en producción.");
    files++;
  }
}
await inspect("dist/desktop");
await inspect("dist/viewer");
const manifest = JSON.parse(
  await readFile("public/catalog/manifest.json", "utf8"),
);
for (const item of manifest.items)
  if (
    (await stat(path.join("dist/desktop/catalog", item.file))).size !==
    item.bytes
  )
    throw Error("Falta un modelo en producción: " + item.id);
console.log(
  `${files} archivos revisados; ${manifest.items.length} modelos locales. Sin documentación interna, emisor ni API de desarrollo.`,
);
