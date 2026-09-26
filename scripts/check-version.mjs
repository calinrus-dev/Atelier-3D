import { readFile } from "node:fs/promises";
const pkg = JSON.parse(await readFile("package.json", "utf8"));
for (const file of [
  "package-lock.json",
  "apps/desktop/src-tauri/tauri.conf.json",
])
  if (JSON.parse(await readFile(file, "utf8")).version !== pkg.version)
    throw Error("Versión diferente en " + file);
for (const file of [
  "apps/desktop/src-tauri/Cargo.toml",
  "apps/desktop/src-tauri/Cargo.lock",
])
  if (
    !(await readFile(file, "utf8"))
      .replaceAll("\r\n", "\n")
      .includes(`name = "atelier-3d"\nversion = "${pkg.version}"`)
  )
    throw Error("Versión diferente en " + file);
console.log("Versión:", pkg.version);
