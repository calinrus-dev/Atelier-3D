import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { zipSync, unzipSync } from "fflate";
const version = JSON.parse(await readFile("package.json", "utf8")).version;
if (version !== "0.6.0") throw Error("This release manifest is for 0.6.0");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const reports = [
  "apartment-native-0.6-qa.json",
  "installed-normal-0.6-qa.json",
  "controls-web-0.6-qa.json",
  "license-native-0.6-qa.json",
  "keyboard-native-0.6.0-qa.json",
  "keyboard-web-0.6.0-qa.json",
  "navigation-web-0.6.0-qa.json",
  "apartment-publication-0.6-qa.json",
  "navigation-native-0.6.0-qa.json",
];
for (const name of reports) {
  const q = JSON.parse(await readFile("examples/" + name, "utf8"));
  if (q.version !== version || !(q.pass || q.status === "pass"))
    throw Error("Pending QA: " + name);
}
const storage = path.join(process.env.APPDATA, "local.atelier3d.desktop");
const doc = JSON.parse(
  await readFile(
    path.join(storage, "projects/example-apartment-0-5.json"),
    "utf8",
  ),
);
const entries = { "project.json": Buffer.from(JSON.stringify(doc, null, 2)) };
for (const hash of Object.keys(doc.resources)) {
  const bytes = await readFile(path.join(storage, "assets", hash + ".glb"));
  if (sha(bytes) !== hash) throw Error("Asset hash mismatch");
  entries["assets/" + hash + ".glb"] = bytes;
}
const files = {
  "piso.atelierproj": Buffer.from(zipSync(entries, { level: 6 })),
};
files["Atelier 3D.exe"] = await readFile("release/Atelier 3D.exe");
if (
  sha(files["Atelier 3D.exe"]) !==
  sha(await readFile("apps/desktop/src-tauri/target/release/atelier-3d.exe"))
)
  throw Error("Executable differs from build");
files["Atelier 3D_0.6.0_x64-setup.exe"] = await readFile(
  "apps/desktop/src-tauri/target/release/bundle/nsis/Atelier 3D_0.6.0_x64-setup.exe",
);
files["recorrido-piso.mp4"] = await readFile(
  "examples/apartment-0.6/recorrido.mp4",
);
files["piso.png"] = await readFile("examples/apartment-0.5/overview.png");
for (const name of [
  "USER_GUIDE_ES.md",
  "CONTROLS_0_6_PLAN_ES.md",
  "LICENSES_ES.md",
  "STATUS.md",
  "QA_REPORT.md",
  "COMPETITIVE_RESEARCH_ES.md",
  "ANALYSIS_ACTION_PLAN_ES.md",
  "APARTMENT_VR_PLAN_ES.md",
  "INTEROPERABILITY_ES.md",
  "DECISIONS.md",
  "DEPENDENCIES.md",
  "ASSET_LICENSES.md",
  "THIRD_PARTY_NOTICES.txt",
])
  files["docs/" + name] = await readFile("docs/" + name);
for (const name of reports)
  files["pruebas/" + name] = await readFile("examples/" + name);
async function addFolder(dir, prefix) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, item.name),
      name = prefix + item.name;
    if (item.isDirectory()) await addFolder(file, name + "/");
    else files[name] = await readFile(file);
  }
}
const nativeReport = JSON.parse(
  await readFile("examples/apartment-native-0.6-qa.json", "utf8"),
);
// Package the exact native export tested, without earlier bundles left in example copies.
await addFolder(nativeReport.publication, "publicacion/");
files["LEEME.txt"] = Buffer.from(
  `Atelier 3D ${version}\n\nAbre Atelier 3D.exe o utiliza el instalador incluido. En el primer inicio, copia el código del equipo y solicita su archivo de licencia. Actívalo con Abrir archivo de licencia. Cada licencia dura 30 días desde su emisión. El instalador NSIS no está firmado; su instalación en un equipo limpio está pendiente de prueba.\n\nPara abrir el ejemplo: Inicio > Abrir proyecto portable > piso.atelierproj. Contiene cinco estancias, muebles, huecos, luces y un recorrido editable. Guardar trabaja sobre una copia local.\n\nrecorrido-piso.mp4 es un vídeo real de seis segundos, H.264, 1280×720, 30 FPS. FFmpeg no se redistribuye; para generar otro vídeo se necesita una instalación local detectada o elegida en Exportar.\n\nAyuda permite reasignar atajos. Derecho arrastrado gira, Mayús+derecho desplaza; la rueda hace zoom. Configuración permite ajustar la navegación. En Recorrer, WASD/flechas caminan y arrastrar mira. La captura continua del ratón funciona en navegador; el escritorio usa arrastre. XR requiere un navegador/runtime/dispositivo compatible y no tiene una prueba física certificada.\n\npublicacion/ contiene el visor independiente; sírvelo por HTTP local o HTTPS. Abrir index.html con file:// no es el flujo de publicación. No se ha subido a Internet.\n\nConsulta docs/STATUS.md para saber qué está implementado y qué sigue pendiente, y docs/QA_REPORT.md para las pruebas. Windows necesita WebView2. El ejecutable incluye el catálogo y el visor.\n`,
);
files["SHA256SUMS.txt"] = Buffer.from(
  Object.entries(files)
    .map(([name, bytes]) => `${sha(bytes)}  ${name}`)
    .join("\n") + "\n",
);
files["release-manifest.json"] = Buffer.from(
  JSON.stringify(
    {
      version,
      date: new Date().toISOString(),
      projectId: doc.id,
      installerSigned: false,
      cleanMachineInstallTested: false,
      files: Object.fromEntries(
        Object.entries(files).map(([n, b]) => [
          n,
          { bytes: b.length, sha256: sha(b) },
        ]),
      ),
    },
    null,
    2,
  ),
);
for (const [name, bytes] of Object.entries(files)) {
  const target = path.join("release", name);
  await mkdir(path.dirname(target), { recursive: true });
  if (name !== "Atelier 3D.exe") await writeFile(target, bytes);
}
for (const name of Object.keys(files)) {
  if (
    /atelier-license|issuer-key|manager-url|Licencias.*exe|license-manager.*exe/i.test(
      name,
    )
  )
    throw Error("Private issuer or activation file in distribution: " + name);
}
const zip = zipSync(
  Object.fromEntries(
    Object.entries(files).map(([n, b]) => ["Atelier 3D/" + n, b]),
  ),
  { level: 6 },
);
const check = unzipSync(zip);
for (const [name, bytes] of Object.entries(files))
  if (sha(check["Atelier 3D/" + name]) !== sha(bytes))
    throw Error("ZIP mismatch " + name);
await writeFile("Atelier-3D-Windows.zip", zip);
await writeFile(
  "Atelier-3D-Windows.zip.sha256",
  sha(zip) + "  Atelier-3D-Windows.zip\n",
);
const report = {
  version,
  date: new Date().toISOString(),
  pass: true,
  files: Object.keys(files).length,
  zipBytes: zip.length,
  zipSha256: sha(zip),
  exeSha256: sha(files["Atelier 3D.exe"]),
  installerSha256: sha(files["Atelier 3D_0.6.0_x64-setup.exe"]),
  portableAssets: Object.keys(doc.resources).length,
};
await writeFile(
  "examples/package-0.6-qa.json",
  JSON.stringify(report, null, 2),
);
console.log(report);
