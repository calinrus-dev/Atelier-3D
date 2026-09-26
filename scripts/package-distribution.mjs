import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { zipSync, unzipSync } from "fflate";
const pkg = JSON.parse(await readFile("package.json", "utf8")),
  config = JSON.parse(
    await readFile("apps/desktop/src-tauri/tauri.conf.json", "utf8"),
  );
const cargo = await readFile("apps/desktop/src-tauri/Cargo.toml", "utf8");
if (
  !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(pkg.version) ||
  config.version !== pkg.version ||
  cargo.match(/^version\s*=\s*"([^"]+)"/m)?.[1] !== pkg.version
)
  throw Error("Las versiones del proyecto no coinciden.");
if (
  process.env.GITHUB_REF_TYPE === "tag" &&
  process.env.GITHUB_REF_NAME !== `v${pkg.version}`
)
  throw Error("La etiqueta Git no coincide con la versión compilada.");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const installer = `Atelier 3D_${pkg.version}_x64-setup.exe`,
  source = `apps/desktop/src-tauri/target/release/bundle/nsis/${installer}`;
const bytes = await readFile(source);
if (bytes.length < 1000000 || bytes.subarray(0, 2).toString() !== "MZ")
  throw Error("No hay un instalador Windows válido.");
const name = `Atelier-3D-v${pkg.version}.zip`,
  zip = zipSync({ [installer]: bytes }, { level: 0 }),
  entries = unzipSync(zip);
if (Object.keys(entries).length !== 1 || sha(entries[installer]) !== sha(bytes))
  throw Error("El ZIP no conserva exactamente el instalador.");
await mkdir("release", { recursive: true });
await mkdir("test-results", { recursive: true });
await writeFile(`release/${name}`, zip);
await writeFile("release/SHA256SUMS.txt", `${sha(zip)}  ${name}\n`);
await copyFile(source, `release/${installer}`);
await writeFile(
  "test-results/distribution.json",
  JSON.stringify(
    {
      version: pkg.version,
      commit: process.env.GITHUB_SHA ?? null,
      installer,
      installerSHA256: sha(bytes),
      zip: name,
      zipSHA256: sha(zip),
      entries: Object.keys(entries),
      issuerIncluded: false,
      internalDocumentationIncluded: false,
    },
    null,
    2,
  ),
);
console.log(`${name}: únicamente ${installer}.`);
