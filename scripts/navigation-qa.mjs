import { chromium, expect } from "@playwright/test";
import { readFile, readdir, writeFile, cp } from "node:fs/promises";
import path from "node:path";
const browser = await chromium.connectOverCDP("http://127.0.0.1:9224");
const page = browser.contexts()[0].pages()[0];
page.setDefaultTimeout(30000);
const root = path.join(
  process.env.APPDATA,
  "local.atelier3d.desktop",
  "projects",
);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const pause = () => page.waitForTimeout(1400);
const report = {
  date: new Date().toISOString(),
  physicalTouchpadTested: false,
};
try {
  if (await page.locator(".editor").count()) {
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await pause();
    await page.locator(".brand.compact").click();
  }
  const fixture = JSON.parse(
    await readFile("examples/demo-project.json", "utf8"),
  );
  fixture.id = "qa-navigation";
  fixture.name = "Salón Serena · Demo verificada";
  fixture.modified = new Date().toISOString();
  await page.evaluate(
    (document) =>
      window.__TAURI_INTERNALS__.invoke("save_project", {
        document,
        thumbnail: null,
      }),
    fixture,
  );
  await page.reload();
  await page
    .getByRole("button", { name: /Salón Serena · Demo verificada/ })
    .first()
    .click();
  const name = await page
    .getByLabel("Nombre del proyecto", { exact: true })
    .inputValue();
  const files = await readdir(root);
  let file;
  for (const f of files.filter((f) => f.endsWith(".json"))) {
    const d = JSON.parse(await readFile(path.join(root, f), "utf8"));
    if (d.name === name) {
      file = path.join(root, f);
      break;
    }
  }
  if (!file) throw Error("No se encuentra el proyecto nativo abierto");
  const read = async () => JSON.parse(await readFile(file, "utf8"));
  const save = async () => {
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      page.getByText("Proyecto guardado en disco.", { exact: true }),
    ).toBeVisible();
    await pause();
    return read();
  };
  const distance = (d) =>
    Math.hypot(...d.camera.position.map((v, i) => v - d.camera.target[i]));
  if (await page.locator(".library-drawer").count())
    await page
      .getByRole("button", { name: "Biblioteca de modelos", exact: true })
      .click();
  await page
    .getByRole("button", { name: "Encuadrar toda la escena", exact: true })
    .click();
  await pause();
  const original = await save();
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("+");
  await pause();
  const plus = await save();
  expect(distance(plus)).toBeLessThan(distance(original) * 0.95);
  const savedAgain = await save();
  expect(distance(savedAgain)).toBeCloseTo(distance(plus), 3);
  report.cameraStableAfterSave = true;
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("-");
  await pause();
  const minus = await save();
  expect(distance(minus)).toBeGreaterThan(distance(plus) * 1.05);
  const box = await page.locator("canvas").boundingBox();
  const x = box.x + box.width * 0.55,
    y = box.y + box.height * 0.5;
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -60);
  await pause();
  const scroll = await save();
  expect(distance(scroll)).toBeLessThan(distance(minus) * 0.95);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseWheel",
    x,
    y,
    deltaX: 0,
    deltaY: -24,
    modifiers: 2,
  });
  await pause();
  const pinch = await save();
  expect(distance(pinch)).toBeLessThan(distance(scroll) * 0.9);
  expect(await page.evaluate(() => visualViewport.scale)).toBe(1);
  report.cameraDistances = {
    original: distance(original),
    plus: distance(plus),
    minus: distance(minus),
    scroll: distance(scroll),
    pinch: distance(pinch),
  };
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("7");
  await pause();
  const top = await save();
  const delta = top.camera.position.map((v, i) => v - top.camera.target[i]);
  expect(delta[1] / Math.hypot(...delta)).toBeGreaterThan(0.99);
  report.topView = true;
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("ArrowRight");
  await pause();
  const pan = await save();
  expect(pan.camera.target).not.toEqual(top.camera.target);
  report.keyboardPan = true;
  await page
    .getByRole("button", { name: "Encuadrar toda la escena", exact: true })
    .click();
  await pause();
  await page
    .locator(".tree-node")
    .filter({ hasText: "Sofá Lino" })
    .first()
    .click({ button: "right" });
  await expect(page.getByRole("menu")).toBeVisible();
  await page.screenshot({ path: "examples/native-context-menu.png" });
  await page.getByRole("menuitem", { name: /Centrar pieza/ }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  report.contextMenu = true;
  await page
    .getByRole("button", { name: "Biblioteca de modelos", exact: true })
    .click();
  // Scene resources provide enough real cards to exercise horizontal overflow.
  await page
    .getByRole("button", { name: "Recursos de esta escena", exact: true })
    .click();
  const strip = page.locator(".asset-strip");
  expect(await strip.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  await strip.evaluate((e) => (e.scrollLeft = 0));
  await strip.hover();
  await page.mouse.wheel(0, 280);
  await expect
    .poll(() => strip.evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(0);
  report.libraryWheel = true;
  expect(
    await page.locator(".library-drawer").evaluate((e) => e.scrollTop),
  ).toBe(0);
  await page
    .getByRole("button", { name: "Biblioteca de modelos", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Mostrar contenido de Arquitectura",
      exact: true,
    })
    .click();
  for (const [name, surface] of [
    ["Suelo", "oak"],
    ["Pared del fondo", "plaster"],
    ["Pared lateral", "plaster"],
  ]) {
    await page.locator(".tree-node").filter({ hasText: name }).first().click();
    await page
      .getByLabel("Textura y relieve", { exact: true })
      .selectOption(surface);
  }
  await page
    .getByRole("button", {
      name: "Mostrar contenido de Sofá Lino",
      exact: true,
    })
    .click();
  await page
    .locator(".tree-node")
    .filter({ hasText: "Fabric_Base" })
    .first()
    .click();
  await page
    .getByLabel("Textura y relieve", { exact: true })
    .selectOption("linen");
  await page.locator(".lighting-control summary").click();
  await page
    .getByRole("button", { name: "Fondo Automático", exact: true })
    .click();
  await page.locator(".lighting-control summary").click();
  await page
    .getByRole("button", { name: "Encuadrar toda la escena", exact: true })
    .click();
  await pause();
  const textured = await save();
  expect(
    textured.nodes.filter((n) =>
      Object.values(n.materials).some((m) => m.surface),
    ).length,
  ).toBeGreaterThanOrEqual(4);
  await cp(file, "examples/demo-project.json");
  report.texturesSaved = true;
  await page
    .getByRole("button", { name: "Ocultar inspector", exact: true })
    .click();
  await pause();
  await page.screenshot({ path: "examples/native-estudio-final.png" });
  report.layout = await page.evaluate(() => {
    const r = document.querySelector(".viewport").getBoundingClientRect();
    return {
      width: innerWidth,
      height: innerHeight,
      viewportWidth: r.width,
      viewportHeight: r.height,
      pageScale: visualViewport.scale,
    };
  });
  expect(errors).toEqual([]);
  report.errors = errors;
  await writeFile(
    "examples/native-navigation-qa.json",
    JSON.stringify(report, null, 2),
  );
  console.log(report);
} catch (e) {
  await page.screenshot({ path: "examples/navigation-failure.png" });
  throw e;
} finally {
  await browser.close();
}
