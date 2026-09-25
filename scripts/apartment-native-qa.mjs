import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile, cp, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
const expect = baseExpect.configure({ timeout: 30000 });
let browser = await chromium.connectOverCDP("http://127.0.0.1:9224");
let p = browser.contexts()[0].pages()[0];
p.setDefaultTimeout(30000);
const report = {
  version: "0.5.0",
  date: new Date().toISOString(),
  projectId: "example-apartment-0-5",
  errors: [],
};
p.on("pageerror", (e) => report.errors.push(e.message));
const field = async (label, value) => {
  const input = p.getByRole("textbox", { name: label, exact: true });
  await input.fill(String(value));
  await input.press("Enter");
};
const undo = () => p.getByTitle("Deshacer · Ctrl+Z", { exact: true }).click();
const read = () =>
  p.evaluate(
    (id) => window.__TAURI_INTERNALS__.invoke("read_project", { id }),
    report.projectId,
  );
const save = async () => {
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await p.waitForTimeout(250);
  return read();
};
try {
  const fixture = JSON.parse(
    await readFile("examples/apartment-0.5/fixture.json", "utf8"),
  );
  fixture.document.id = report.projectId;
  if (await p.locator(".editor").count())
    await p.locator(".brand.compact").click();
  await p.evaluate(async (f) => {
    const invoke = window.__TAURI_INTERNALS__.invoke;
    for (const [hash, data] of Object.entries(f.assets)) {
      if ((await invoke("store_asset", { data })) !== hash)
        throw Error("Asset hash mismatch");
    }
    await invoke("save_project", { document: f.document, thumbnail: null });
  }, fixture);
  await p.reload();
  await p
    .getByRole("button", { name: /Piso · Ejemplo 0.5/ })
    .first()
    .click();
  await expect(p.locator("canvas").first()).toBeVisible();
  const rooms = fixture.document.nodes.filter((n) => n.roomConfig),
    living = rooms[0],
    kitchen = rooms[1];
  await p
    .getByLabel("Estancia activa", { exact: true })
    .selectOption(living.id);
  await p.getByLabel(/^Conectar con/).selectOption(kitchen.id);
  await p
    .getByRole("button", { name: "+ Añadir estancia contigua", exact: true })
    .click();
  await expect(
    p.getByRole("alert").filter({ hasText: /se solapa/ }),
  ).toBeVisible();
  report.overlapRejected = true;
  await p.getByRole("button", { name: "Combinar ambas", exact: true }).click();
  let d = await save();
  expect(d.nodes.filter((n) => n.roomConfig)).toHaveLength(4);
  expect(
    d.nodes.find((n) => n.id === living.id).roomConfig.cells.length,
  ).toBeGreaterThan(2);
  expect(d.nodes.filter((n) => n.catalogId)).toHaveLength(
    fixture.document.nodes.filter((n) => n.catalogId).length,
  );
  await undo();
  d = await save();
  expect(d.nodes.filter((n) => n.roomConfig)).toHaveLength(5);
  report.mergeUndo = true;
  await p.locator(".tree-node").getByText("Salón", { exact: true }).click();
  await p
    .locator(".tree-node")
    .getByText("Cocina", { exact: true })
    .click({ modifiers: ["Control"] });
  await p
    .getByRole("button", { name: "Combinar estancias", exact: true })
    .click();
  d = await save();
  expect(d.nodes.filter((n) => n.roomConfig)).toHaveLength(4);
  await undo();
  report.multiselectionMerge = true;
  await p
    .getByLabel("Estancia activa", { exact: true })
    .selectOption(living.id);
  await p.getByLabel(/^Añadir junto a esta estancia/).selectOption("west");
  await p
    .getByRole("button", { name: "+ Añadir estancia contigua", exact: true })
    .click();
  await expect(p.getByLabel("Estancia activa").locator("option")).toHaveCount(
    6,
  );
  await p.getByLabel(/^Conectar con/).selectOption(living.id);
  await p
    .getByRole("button", { name: "Abrir puerta común", exact: true })
    .click();
  d = await save();
  expect(d.nodes.filter((n) => n.roomConfig)).toHaveLength(6);
  expect(
    d.nodes.filter((n) => n.roomConfig).at(-1).roomConfig.openings,
  ).toHaveLength(1);
  await undo();
  await undo();
  d = await save();
  expect(d.nodes.filter((n) => n.roomConfig)).toHaveLength(5);
  report.adjacentRoomAndDoor = true;
  await p
    .getByLabel("Estancia activa", { exact: true })
    .selectOption(living.id);
  await p.locator("summary").filter({ hasText: "Puertas y ventanas" }).click();
  await p.locator(".opening-item summary").first().click();
  await field("Ancho del hueco", 0.95);
  d = await save();
  const opening = d.nodes.find((n) => n.id === living.id).roomConfig
    .openings[0];
  expect(
    d.nodes
      .find((n) => n.id === kitchen.id)
      .roomConfig.openings.find((o) => o.link === opening.link).width,
  ).toBe(0.95);
  await undo();
  report.linkedDoorEdit = true;
  await p
    .getByLabel("Estancia activa", { exact: true })
    .selectOption(living.id);
  await p
    .locator("summary")
    .filter({ hasText: /^Iluminación/ })
    .click();
  await p
    .locator(".inspector")
    .getByLabel(/^Ambiente/)
    .selectOption("night");
  d = await save();
  expect(d.lighting.environment.preset).toBe("night");
  await p.screenshot({ path: "examples/apartment-0.5/native-night.png" });
  await p
    .locator(".inspector")
    .getByLabel(/^Ambiente/)
    .selectOption("day");
  await p.getByRole("button", { name: "+ Foco", exact: true }).click();
  await field("Flujo luminoso", 650);
  d = await save();
  expect(d.lights).toHaveLength(6);
  expect(d.lights.at(-1).lumens).toBe(650);
  await p
    .getByRole("button", { name: "Eliminar luminaria", exact: true })
    .click();
  report.lightEditAndEnvironment = true;
  await p.getByRole("button", { name: "Recorrer · V", exact: true }).click();
  await p.locator("summary").filter({ hasText: "Recorrido del piso" }).click();
  await p
    .getByRole("button", {
      name: "+ Guardar punto desde esta vista",
      exact: true,
    })
    .click();
  const view = p.locator(".scene-viewport");
  await view.focus();
  await p.keyboard.down("KeyW");
  await p.waitForTimeout(350);
  await p.keyboard.up("KeyW");
  await p
    .getByRole("button", {
      name: "+ Guardar punto desde esta vista",
      exact: true,
    })
    .click();
  await expect(p.locator(".tour-point")).toHaveCount(2);
  await p.getByRole("button", { name: "Volver a editar", exact: true }).click();
  await p.getByRole("button", { name: "Recorrer · V", exact: true }).click();
  await p.locator("summary").filter({ hasText: "Recorrido del piso" }).click();
  await expect(p.locator(".tour-point")).toHaveCount(2);
  await p.getByRole("button", { name: "Añadir al vídeo", exact: true }).click();
  d = await save();
  expect(d.film.shots).toHaveLength(2);
  expect(d.film.shots[1].path).toHaveLength(2);
  await p.getByRole("button", { name: "Volver a editar", exact: true }).click();
  await undo();
  report.capturePathAndPreserveDraft = true;
  await save();
  await p.locator(".brand.compact").click();
  await p
    .getByRole("button", { name: /Piso · Ejemplo 0.5/ })
    .first()
    .click();
  d = await read();
  expect(d.film.shots).toHaveLength(1);
  expect(d.lights).toHaveLength(5);
  report.reopened = true;
  await p.getByRole("tab", { name: "Vídeo", exact: true }).click();
  await p
    .getByRole("button", { name: "Secuencia de vídeo…", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Reproducir secuencia", exact: true })
    .click();
  await expect
    .poll(() =>
      p.getByLabel("Tiempo de secuencia", { exact: true }).inputValue(),
    )
    .not.toBe("0");
  await p
    .getByRole("button", { name: "Pausar secuencia", exact: true })
    .click();
  await p.screenshot({ path: "examples/apartment-0.5/native-sequence.png" });
  await p
    .getByRole("button", { name: "Exportar secuencia…", exact: true })
    .click();
  await p.getByLabel("Calidad MP4", { exact: true }).selectOption("draft");
  await p.getByRole("button", { name: "Exportar MP4", exact: true }).click();
  try {
    await expect(
      p.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
    ).toBeVisible({ timeout: 240000 });
  } catch (e) {
    if (!/session closed|has been closed/i.test(String(e))) throw e;
    report.cdpReconnect = true;
    browser = await chromium.connectOverCDP("http://127.0.0.1:9224");
    p = browser.contexts()[0].pages()[0];
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => report.errors.push(e.message));
    await expect(
      p.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
    ).toBeVisible({ timeout: 240000 });
  }
  const video = await p.locator(".output-result p").innerText();
  await cp(video, "examples/apartment-0.5/recorrido.mp4");
  report.video = JSON.parse(
    await readFile(path.join(path.dirname(video), "verification.json"), "utf8"),
  );
  expect(report.video.streams[0].nb_read_frames).toBe("180");
  expect(report.video.streams[0].duration).toBe("6.000000");
  execFileSync("ffmpeg", ["-v", "error", "-i", video, "-f", "null", "-"], {
    stdio: "pipe",
  });
  report.decode = true;
  await p
    .getByRole("button", { name: "Historial de exportaciones…", exact: true })
    .click();
  await p.getByRole("button", { name: "Ver", exact: true }).first().click();
  await p.locator("video").evaluate((v) => v.play());
  await expect
    .poll(() => p.locator("video").evaluate((v) => v.currentTime))
    .toBeGreaterThan(1);
  report.historyPlayback = true;
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await p.getByRole("button", { name: /Configurador web ↗/ }).click();
  await expect(p.frameLocator("iframe").locator("canvas")).toBeVisible();
  const folder = (
    await p.locator(".presentation-overlay header small").innerText()
  ).split(" · servidor local")[0];
  await mkdir("examples/publicacion-0.5", { recursive: true });
  await cp(folder, "examples/publicacion-0.5", { recursive: true });
  const manifest = JSON.parse(
    await readFile(path.join(folder, "manifest.json"), "utf8"),
  );
  expect(manifest.runtimeVersion).toBe("0.5.0");
  expect(manifest.scene.nodes.filter((n) => n.roomConfig)).toHaveLength(5);
  report.publication = folder;
  await p
    .getByRole("button", { name: "Volver al editor", exact: true })
    .click();
  await p.getByRole("tab", { name: "Vistas", exact: true }).click();
  await p
    .getByRole("button", { name: "Encuadrar toda la escena", exact: true })
    .click();
  await save();
  await p.screenshot({ path: "examples/apartment-0.5/native-editor.png" });
  expect(report.errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.failure = String(e);
  await p
    .screenshot({ path: "examples/apartment-0.5/native-failure.png" })
    .catch(() => {});
  throw e;
} finally {
  await writeFile(
    "examples/apartment-native-0.5-qa.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
console.log(report);
