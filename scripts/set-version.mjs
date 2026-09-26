import { readFile, writeFile } from "node:fs/promises";
const version = process.argv[2];
if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version ?? ""))
  throw Error("Indica una versión semántica.");
for (const file of [
  "package.json",
  "package-lock.json",
  "apps/desktop/src-tauri/tauri.conf.json",
]) {
  const data = JSON.parse(await readFile(file, "utf8"));
  data.version = version;
  if (data.packages?.[""]) data.packages[""].version = version;
  await writeFile(file, JSON.stringify(data, null, 2) + "\n");
}
const cargo = "apps/desktop/src-tauri/Cargo.toml";
await writeFile(
  cargo,
  (await readFile(cargo, "utf8")).replace(
    /(\[package\]\s+name\s*=\s*"atelier-3d"\s+version\s*=\s*)"[^"]+"/,
    '$1"' + version + '"',
  ),
);
const lock = "apps/desktop/src-tauri/Cargo.lock";
await writeFile(
  lock,
  (await readFile(lock, "utf8")).replace(
    /(\[\[package\]\]\s+name = "atelier-3d"\s+version = )"[^"]+"/,
    '$1"' + version + '"',
  ),
);
console.log("Versión unificada:", version);
