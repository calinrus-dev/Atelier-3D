import { spawnSync } from "node:child_process";
import { mkdir, readFile, copyFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const manifest = "apps/desktop/src-tauri";
const inherited = JSON.parse(process.env.TAURI_CONFIG || "{}");
const result = spawnSync(
  "cargo",
  [
    "build",
    "--release",
    "--locked",
    "--manifest-path",
    path.join(manifest, "Cargo.toml"),
    "--features",
    "agent-extension",
    "--bin",
    "atelier-agent",
  ],
  {
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      TAURI_CONFIG: JSON.stringify({
        ...inherited,
        bundle: { ...inherited.bundle, resources: null },
      }),
    },
  },
);
if (result.status !== 0)
  throw Error("No se pudo compilar el complemento de agente.");
await mkdir("release", { recursive: true });
const asset = path.join("release", "atelier-agent.exe");
await copyFile(
  path.join(
    process.env.CARGO_TARGET_DIR ?? path.join(manifest, "target"),
    "release",
    "atelier-agent.exe",
  ),
  asset,
);
if (process.env.ATELIER_SIGN_CERT_SHA1) {
  const signed = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      "scripts/sign-windows.ps1",
      "-BinaryPath",
      asset,
    ],
    { stdio: "inherit", windowsHide: true },
  );
  if (signed.status !== 0) throw Error("No se pudo firmar el complemento.");
}
const hash = createHash("sha256")
  .update(await readFile(asset))
  .digest("hex");
await writeFile(asset + ".sha256", hash + "  atelier-agent.exe\n");
const metadataResult = spawnSync(
  "cargo",
  [
    "metadata",
    "--locked",
    "--format-version",
    "1",
    "--manifest-path",
    path.join(manifest, "Cargo.toml"),
    "--features",
    "agent-extension",
    "--filter-platform",
    "x86_64-pc-windows-msvc",
  ],
  { encoding: "utf8", windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
);
if (metadataResult.status !== 0)
  throw Error("No se pudo inventariar el complemento.");
const metadata = JSON.parse(metadataResult.stdout);
const packages = new Map(metadata.packages.map((pkg) => [pkg.id, pkg]));
const resolve = new Map(metadata.resolve.nodes.map((node) => [node.id, node]));
const local = resolve.get(metadata.resolve.root);
// The workspace package also builds the desktop editor. Start with the crates
// imported by this executable, using the features resolved by the locked build.
const imports = new Set(["base64", "reqwest", "serde", "serde_json", "url"]);
const roots = local.deps
  .filter((dep) => imports.has(dep.name))
  .map((dep) => dep.pkg);
if (roots.length !== imports.size)
  throw Error("Inventario de dependencias incompleto.");
const children = (id) =>
  resolve
    .get(id)
    .deps.filter((dep) => dep.dep_kinds.some(({ kind }) => kind !== "dev"))
    .map((dep) => dep.pkg);
const seen = new Set();
function visit(id) {
  if (seen.has(id)) return;
  seen.add(id);
  for (const child of children(id)) visit(child);
}
roots.forEach(visit);
const ref = (id) => {
  const { name, version } = packages.get(id);
  return `pkg:cargo/${name}@${version}`;
};
const pluginVersion = packages.get(local.id).version;
const application = `atelier-agent:${pluginVersion}`;
const ids = [...seen].sort((a, b) => ref(a).localeCompare(ref(b), "en"));
const sbom = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  version: 1,
  metadata: {
    component: {
      type: "application",
      name: "atelier-agent",
      version: pluginVersion,
      "bom-ref": application,
      hashes: [{ alg: "SHA-256", content: hash }],
    },
  },
  components: ids.map((id) => {
    const pkg = packages.get(id);
    return {
      type: "library",
      name: pkg.name,
      version: pkg.version,
      purl: ref(id),
      "bom-ref": ref(id),
      ...(pkg.license ? { licenses: [{ expression: pkg.license }] } : {}),
    };
  }),
  dependencies: [
    { ref: application, dependsOn: roots.map(ref).sort() },
    ...ids.map((id) => ({
      ref: ref(id),
      dependsOn: [...new Set(children(id).map(ref))].sort(),
    })),
  ],
};
await writeFile(
  path.join("release", "atelier-agent.cdx.json"),
  JSON.stringify(sbom, null, 2) + "\n",
);
await writeFile(path.join(manifest, ".agent-sha256"), hash + "\n");
console.log("SHA-256 del complemento:", hash);
