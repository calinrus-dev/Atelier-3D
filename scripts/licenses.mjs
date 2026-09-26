import { readFile, readdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
const pkg = JSON.parse(await readFile("package.json", "utf8"));
const notices = [];
const deps = [];
const seen = new Set();
async function collect(dir, name, version, license) {
  const key = `${name}@${version}`;
  if (seen.has(key)) return;
  seen.add(key);
  const files = (await readdir(dir, { withFileTypes: true })).filter(
    (f) =>
      f.isFile() &&
      /^(license|copying|notice|third[-_]party[-_]licenses)([.-]|$)/i.test(
        f.name,
      ),
  );
  notices.push(
    `\n${"=".repeat(70)}\n${key} — ${license ?? "Consultar upstream"}\n`,
  );
  for (const f of files)
    notices.push(
      `--- ${f.name} ---\n${await readFile(path.join(dir, f.name), "utf8")}\n`,
    );
}
async function scan(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const p = path.join(dir, entry.name);
    if (entry.name.startsWith("@")) {
      await scan(p);
      continue;
    }
    try {
      const data = JSON.parse(
        await readFile(path.join(p, "package.json"), "utf8"),
      );
      await collect(p, data.name, data.version, data.license);
      if (pkg.dependencies[data.name] || pkg.devDependencies[data.name])
        deps.push(
          `- ${data.name} ${data.version} — ${data.license ?? "ver avisos"}${pkg.devDependencies[data.name] ? " (desarrollo)" : ""}`,
        );
      try {
        await scan(path.join(p, "node_modules"));
      } catch {}
    } catch {}
  }
}
await scan("node_modules");
await collect(
  "packages/viewer-runtime/baker-assets",
  "Atelier packaged xatlas and denoise assets",
  "1",
  "MIT / Apache-2.0 / BSD-2-Clause",
);
const cargo = JSON.parse(
  execFileSync(
    "cargo",
    [
      "metadata",
      "--format-version",
      "1",
      "--manifest-path",
      "apps/desktop/src-tauri/Cargo.toml",
    ],
    { encoding: "utf8", maxBuffer: 20e6 },
  ),
);
for (const crate of cargo.packages)
  if (crate.source)
    await collect(
      path.dirname(crate.manifest_path),
      crate.name,
      crate.version,
      crate.license,
    );
await writeFile(
  "docs/THIRD_PARTY_NOTICES.txt",
  `Atelier 3D ${pkg.version} — avisos de terceros\nInventario obtenido de paquetes instalados y Cargo.lock. FFmpeg no está redistribuido en la aplicación.\n${notices.join("\n")}`,
);
await writeFile(
  "docs/DEPENDENCIES.md",
  `# Dependencias verificadas\n\nNode 24.17.0; Rust/Cargo 1.96.0; Windows x64; Visual Studio 2022. Versiones directas exactas en package.json, Cargo.toml y lockfiles.\n\n${deps.sort().join("\n")}\n\nRust: Tauri 2.11.6, tauri-build 2.6.3 (MIT/Apache-2.0), rusqlite 0.40.2 (MIT), rfd 0.17.2 (MIT), serde 1.0.229 (MIT/Apache-2.0), serde_json 1.0.151 (MIT/Apache-2.0), sha2 0.10.9 (MIT/Apache-2.0), base64 0.22.1 (MIT/Apache-2.0), uuid 1.26.1 (MIT/Apache-2.0), tiny_http 0.12.0 (MIT/Apache-2.0), fs2 0.4.3 (MIT/Apache-2.0), zip 4.6.1 (MIT), percent-encoding 2.3.2 (MIT/Apache-2.0), tempfile 3.27.0 (MIT/Apache-2.0, pruebas).\n\nCompatibilidad: Fiber 9.8.1 declara React >=19 <19.4; Drei 10.7.8 declara React ^19 y Fiber ^9. Vite 8.3.1 admite Node >=22.12.0. TypeScript 6.0.3 se selecciona porque typescript-eslint 8.70.1 admite <6.1; no se usa TypeScript 7 sin soporte de lint.\n\nFFmpeg externo detectado: 2025-06-28-git-cfd1f81e7d-full_build-www.gyan.dev, --enable-gpl --enable-version3 --enable-libx264. FFprobe del mismo build. Encoder libx264 probado y clip validado. No se incluye este binario en el ejecutable; puede elegirse una instalación local desde Exportar.\n\nAvisos y textos de licencias: THIRD_PARTY_NOTICES.txt. Comprobación npm audit: 0 vulnerabilidades reportadas el 25/09/2026 tras actualizar tsx/esbuild. Eso no constituye una auditoría de seguridad completa.\n`,
);
console.log(`Avisos recogidos para ${seen.size} paquetes/crates`);
