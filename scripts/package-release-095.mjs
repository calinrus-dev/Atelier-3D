import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { zipSync, unzipSync } from "fflate";
const pkg = JSON.parse(await readFile("package.json", "utf8"));
if (pkg.version !== "0.9.5") throw Error("Versión inesperada");
const sha = (b) => createHash("sha256").update(b).digest("hex");
for (const name of ["native", "render", "flow", "ifc-native", "licencias"]) {
  const report = JSON.parse(
    await readFile(`examples/release-0.9.5/${name}.json`, "utf8"),
  );
  if (!report.pass) throw Error("Falta QA: " + name);
}
const name = "Atelier 3D_0.9.5_x64-setup.exe",
  installer = "apps/desktop/src-tauri/target/release/bundle/nsis/" + name;
const bytes = await readFile(installer),
  installation = JSON.parse(
    await readFile(".local-test/installed095.json", "utf8"),
  );
if (
  !installation.Pass ||
  installation.InstallerSHA256.toLowerCase() !== sha(bytes)
)
  throw Error("El instalador no coincide con el instalado y verificado");
const zip = zipSync({ [name]: bytes }, { level: 0 }),
  entries = unzipSync(zip);
if (Object.keys(entries).length !== 1 || sha(entries[name]) !== sha(bytes))
  throw Error("Paquete inválido");
await mkdir("release", { recursive: true });
await writeFile("release/Atelier-3D-v0.9.5.zip", zip);
await writeFile(
  "examples/release-0.9.5/distribution.json",
  JSON.stringify(
    {
      version: pkg.version,
      installer: name,
      installerBytes: bytes.length,
      installerSHA256: sha(bytes),
      zipBytes: zip.length,
      zipSHA256: sha(zip),
      installedSHA256: installation.InstalledSHA256,
      contents: Object.keys(entries),
      authenticode: "not-signed",
      privateIssuerIncluded: false,
      internalDocumentationIncluded: false,
      builtAt: (await stat(installer)).mtime.toISOString(),
    },
    null,
    2,
  ),
);
console.log(
  `Distribución verificada: un instalador, ${(zip.length / 1048576).toFixed(1)} MiB. Sin generador ni llaves.`,
);
