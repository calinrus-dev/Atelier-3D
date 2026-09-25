import {
  readFile,
  writeFile,
  cp,
  rename,
  readdir,
  mkdir,
  stat,
} from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { zipSync, unzipSync } from "fflate";
const root = path.resolve("release"),
  storage = path.join(process.env.APPDATA, "local.atelier3d.desktop");
async function portable(id, file) {
  const doc = JSON.parse(
      await readFile(path.join(storage, "projects", id + ".json"), "utf8"),
    ),
    entries = { "project.json": Buffer.from(JSON.stringify(doc, null, 2)) };
  for (const h of Object.keys(doc.resources)) {
    const data = await readFile(path.join(storage, "assets", h + ".glb"));
    if (createHash("sha256").update(data).digest("hex") !== h)
      throw Error("Asset hash mismatch " + h);
    entries[`assets/${h}.glb`] = data;
  }
  const zip = zipSync(entries, { level: 6 });
  await writeFile(path.join(root, file), zip);
  const checked = unzipSync(zip);
  if (JSON.parse(Buffer.from(checked["project.json"]).toString()).id !== id)
    throw Error("Portable mismatch");
  for (const [name, data] of Object.entries(entries))
    if (Buffer.compare(Buffer.from(checked[name]), data) !== 0)
      throw Error("Portable asset mismatch " + name);
  return { file, bytes: zip.length, assets: Object.keys(doc.resources).length };
}
const release = JSON.parse(
    await readFile("examples/release-0.4-qa.json", "utf8"),
  ),
  film = JSON.parse(
    await readFile("examples/cinema-native-0.4-qa.json", "utf8"),
  );
if (!release.pass || !film.pass || !film.historyVideoPlayback)
  throw Error("Pending release QA");
const layoutReports = [
  "layout-web-0.4.0-qa.json",
  "layout-native-0.4.0-qa.json",
  "navigation-web-0.4-qa.json",
  "navigation-native-0.4-qa.json",
  "navigation-render-0.4-qa.json",
];
for (const name of layoutReports) {
  const qa = JSON.parse(await readFile("examples/" + name, "utf8"));
  if (!qa.pass || qa.version !== "0.4.0")
    throw Error("Pending interface QA: " + name);
}
for (const name of [
  "native-robustness-0.4-qa.json",
  "web-robustness-0.4-qa.json",
]) {
  const qa = JSON.parse(await readFile("examples/" + name, "utf8"));
  if (
    !qa.reopened ||
    !qa.escapeRestoresExactMatrices ||
    qa.unexpectedErrors.length
  )
    throw Error("Pending manipulation QA: " + name);
}
const studio = JSON.parse(
  await readFile("examples/studio-web-0.4-qa.json", "utf8"),
);
if (!studio.pass || !studio.invalidInsertionRejected)
  throw Error("Pending insertion QA");
const keyboardReports = [
  "keyboard-web-0.4.1-qa.json",
  "keyboard-native-0.4.1-qa.json",
  "navigation-web-0.4.1-qa.json",
  "publication-0.4.1-qa.json",
];
for (const name of keyboardReports) {
  const qa = JSON.parse(await readFile("examples/" + name, "utf8"));
  if (!qa.pass || qa.version !== "0.4.1")
    throw Error("Pending keyboard QA: " + name);
}
await mkdir(root, { recursive: true });
const builtExecutable = await readFile(
  "apps/desktop/src-tauri/target/release/atelier-3d.exe",
);
if (
  Buffer.compare(
    builtExecutable,
    await readFile(path.join(root, "Atelier 3D.exe")),
  ) !== 0
)
  throw Error("Distributed executable differs from the release build");
const report = {
  version: "0.4.1",
  date: new Date().toISOString(),
  mediaExamplesVersion: "0.4.0",
  layoutReports,
  keyboardReports,
  portables: [],
};
report.portables.push(await portable(release.projectId, "estudio.atelierproj"));
report.portables.push(
  await portable(film.projectId, "secuencia-estancias.atelierproj"),
);
for (const name of [
  "STATUS.md",
  "QA_REPORT.md",
  "USER_GUIDE_ES.md",
  "ASSET_LICENSES.md",
  "THIRD_PARTY_NOTICES.txt",
  "DEPENDENCIES.md",
  "NAVIGATION_PLAN_ES.md",
])
  await cp("docs/" + name, path.join(root, name));
for (const [from, to] of [
  ["studio-render.png", "render-720p.png"],
  ["navigation-0.4.mp4", "navegacion-0.4.mp4"],
  ["orthographic-0.4.png", "planta-720p.png"],
  ["studio-recorrido.mp4", "recorrido-720p.mp4"],
  ["secuencia-estancias.mp4", "secuencia-estancias.mp4"],
])
  await cp("examples/" + from, path.join(root, to));
for (const name of [
  "studio-native-qa.json",
  "studio-web-qa.json",
  "studio-geometry-qa.json",
  "catalog-validation.json",
  "cinema-native-0.4-qa.json",
  "cinema-web-0.4-qa.json",
  "film-render-qa.json",
  "workspace-native-qa.json",
  "workspace-web-qa.json",
  "picking-qa.json",
  "release-0.4-qa.json",
  "native-final-0.3-qa.json",
  "native-robustness-0.4-qa.json",
  "web-robustness-0.4-qa.json",
  "studio-web-0.4-qa.json",
  ...layoutReports,
  ...keyboardReports,
])
  await cp("examples/" + name, path.join(root, name));
for (const [source, dest] of [
  ["publicacion-0.4.1", "publicacion-web"],
  ["publicacion-demo-0.4.1", "publicacion-demo"],
]) {
  const target = path.resolve(root, dest);
  if (!target.startsWith(root + path.sep))
    throw Error("Invalid packaging target");
  try {
    await stat(target);
    const archive = path.resolve("examples", `${dest}-archive-${Date.now()}`);
    if (!archive.startsWith(path.resolve("examples") + path.sep))
      throw Error("Invalid archive");
    await rename(target, archive);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  await cp("examples/" + source, target, { recursive: true });
}
await cp("public/catalog/licenses", path.join(root, "licencias-modelos"), {
  recursive: true,
});
await writeFile(
  path.join(root, "LEEME.txt"),
  `ATELIER 3D · 0.4.1 · Windows x64 · 25/09/2026

Abre Atelier 3D.exe. Inicio separa Proyectos y Plantillas, con siete estancias
amuebladas y 56 muebles offline. Los tres puntos o clic derecho en un proyecto
permiten renombrar, duplicar y eliminar. + Nuevo proyecto permite crear/importar.
Abre estudio.atelierproj o secuencia-estancias.atelierproj desde
+ Nuevo proyecto > Abrir proyecto portable.
La segunda muestra el montaje de dos estancias, sus planos y transición.

Edición / Estancia / Vistas / Vídeo organizan las herramientas.
Ambiente y Propuestas están integrados en esa barra; solo un menú abierto.
Los formularios mantienen las acciones visibles mientras desplazas su contenido.
Clic selecciona. Rueda pulsada o Alt+arrastre orbitan; Mayús+rueda pulsada
o Espacio+arrastre desplazan. Q selecciona; M arrastra la pieza sobre su apoyo;
R gira; E escala. Ctrl/Mayús + clic selecciona varias piezas.
El gestor centra la estancia o el mueble; Configuración permite Conservar/Aislar.
Con el visor enfocado: flechas desplazan la cámara, Mayús+flechas giran.
Mantener continúa; soltar, Esc o cambiar de panel detiene. En Planta solo desplazan.
Touchpad: selecciona su perfil en Configuración; dos dedos desplazan y pinch acerca.
Planta usa proyección ortográfica y conserva su escala al guardar/exportar.
Alt+flechas mueve la pieza según la vista, 10 cm (con Mayús 1 cm); [ y ] giran 15° (con Mayús 90°).
Ctrl+D busca hueco para la copia; Supr elimina; Ctrl+Z deshace; F encuadra.
Configuración incluye tema, acento, escala automática o 90-175% y distribución.
Edición incluye Ajustar y Límites, también disponibles en Configuración.
Los clics exteriores dejan pasar paredes/techo para seleccionar muebles.
V / Recorrer: WASD o flechas, arrastrar para mirar, altura ajustable y Esc para salir.
Clic derecho permite sustituir desde los catálogos conservando posición/giro.
Mis catálogos en Inicio gestiona colecciones personales; dentro del proyecto
puedes copiar una selección propia. El historial está en Exportar.

Vídeo incluye 8 recetas, 14 movimientos, cámara guardada y 3 transiciones,
orden e inclusión por plano/estancia. Revisa los recorridos antes de exportar.
Ver recorridos.html reproduce los ejemplos locales de 0.4 sin servidor.
navegacion-0.4.mp4 muestra una prueba automatizada de los controles (35 s).
publicacion-web y publicacion-demo son paquetes estáticos del runtime 0.4.1;
index.html necesita servidor HTTP. El editor ofrece previsualización local real.

Datos: %APPDATA%\\local.atelier3d.desktop. El ejecutable no necesita Node ni Rust.
Requiere WebView2 y GPU WebGL2. Para MP4: FFmpeg con libx264 y ffprobe (externos,
no incluidos); alternativa: secuencia PNG. Exportar no sube a Internet.

Sin instalador firmado. Gafas físicas, máquina limpia y otras GPU pendientes.
Colisiones aproximadas y huecos de ventanas/puertas aún pendientes.
NAVIGATION_PLAN_ES.md contiene la investigación y el plan solicitado sobre
ratón, touchpad y manipulación. Sus controles están implementados.
Recorrer permite seleccionar por clic breve y consultar variantes.
La valoración con touchpad/ratón físicos sigue pendiente.
Los tres perfiles extra de resolución conservan ejemplos históricos comprobados.
Consulta STATUS.md y QA_REPORT.md; no se declara toda H3/H4 terminada.
`,
);
await writeFile(
  path.join(root, "Ver recorridos.html"),
  `<!doctype html><html lang="es"><meta charset="UTF-8"><title>Atelier 3D · Vídeos</title><style>body{background:#17201b;color:#edf3ee;font:16px system-ui;margin:30px}main{max-width:1280px;margin:auto}video{display:block;width:100%;max-height:70vh;background:#35443b;border-radius:12px}h1{font-size:25px}h2{font-size:19px;margin-top:35px}p{color:#b9c4ba}</style><main><h1>Atelier 3D · Exportaciones 0.4</h1><h2>Secuencia de estancias</h2><p>Dos planos con fundido cruzado · 4 s · 30 FPS · 120 fotogramas</p><video controls src="secuencia-estancias.mp4"></video><h2>Órbita de estudio</h2><p>5 s · 30 FPS · 150 fotogramas · 1280 × 720</p><video controls src="recorrido-720p.mp4" poster="render-720p.png"></video></main></html>`,
);
await cp(
  path.join(root, "Ver recorridos.html"),
  path.join(root, "Ver recorrido.html"),
);
const files = {};
async function collect(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await collect(p);
    else if (e.name !== "SHA256SUMS.txt")
      files[path.relative(root, p).replaceAll("\\", "/")] = await readFile(p);
  }
}
await collect(root);
const hashes =
  Object.entries(files)
    .map(
      ([name, data]) =>
        `${createHash("sha256").update(data).digest("hex")}  ${name}`,
    )
    .join("\n") + "\n";
await writeFile(path.join(root, "SHA256SUMS.txt"), hashes);
files["SHA256SUMS.txt"] = Buffer.from(hashes);
const zipped = zipSync(
  Object.fromEntries(
    Object.entries(files).map(([n, d]) => ["Atelier 3D/" + n, d]),
  ),
  { level: 6 },
);
await writeFile("Atelier-3D-Windows.zip", zipped);
const extracted = unzipSync(zipped);
for (const [n, data] of Object.entries(files)) {
  if (Buffer.compare(Buffer.from(extracted["Atelier 3D/" + n]), data) !== 0)
    throw Error("ZIP mismatch " + n);
}
report.files = Object.keys(files).length;
report.zipBytes = zipped.length;
report.exeSha256 = createHash("sha256")
  .update(files["Atelier 3D.exe"])
  .digest("hex");
report.pass = true;
await writeFile(
  "examples/package-0.4.1-qa.json",
  JSON.stringify(report, null, 2),
);
console.log(report);
