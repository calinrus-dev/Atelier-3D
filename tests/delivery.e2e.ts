import { test, expect } from "@playwright/test";
import { writeFile, mkdir } from "node:fs/promises";
const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
test("foto progresiva: refinar, PNG y cancelar antes de cerrar", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:1420/qa.html");
  const result = await page.evaluate(
    async (root) =>
      (await import(root + "tests/acceptance-photo.ts")).photoAcceptance(),
    root,
  );
  expect(result.samples).toBeGreaterThanOrEqual(1);
  expect(result.refined).toBeGreaterThan(result.samples);
  expect(result.pngBytes).toBeGreaterThan(1000);
  expect([result.pngWidth, result.pngHeight]).toEqual([320, 180]);
  expect(result.distinctColors).toBeGreaterThan(16);
  expect(result.aborted).toBe(true);
  expect(errors).toEqual([]);
});
test("publicación real: PBR, HDR, audio, luz indirecta y dos escenarios", async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:1420/qa.html");
  const result = await page.evaluate(
    async (root) =>
      (
        await import(root + "tests/acceptance-resources.ts")
      ).resourcesAcceptance(),
    root,
  );
  expect(result.snapshots).toBe(2);
  expect(result.publishedRevisionMatches).toBe(true);
  expect(result.lightmaps).toBeGreaterThan(0);
  expect(result.textures).toBeGreaterThan(0);
  expect(result.hdrBytes).toBeGreaterThan(64);
  expect(result.audioBytes).toBeGreaterThan(44);
  expect(result.missingRejected).toBe(true);
  expect(result.projectUnchanged).toBe(true);
  expect(errors).toEqual([]);
  await mkdir("test-results", { recursive: true });
  await writeFile(
    "test-results/publication-resources.png",
    Buffer.from(result.png),
  );
  delete result.png;
  await writeFile(
    "test-results/publication-resources.json",
    JSON.stringify(result, null, 2),
  );
});
test("paneles a 1366×768: árbol, vistas, distribuciones y medición real", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  const canvas = page.locator("main.viewport canvas").first();
  await expect(canvas).toBeVisible();
  await page
    .getByRole("button", { name: "Mapa y vistas", exact: true })
    .click();
  await page.getByLabel("Nombre de nueva vista").fill("Entrada");
  await page
    .getByRole("button", { name: "Guardar vista", exact: true })
    .click();
  await page.getByLabel("Publicar vista Entrada").check();
  await page.locator(".saved-view-details summary").click();
  await page.getByLabel("Capítulo", { exact: true }).fill("Inicio");
  await page.getByLabel("Descripción", { exact: true }).fill("Vista de acceso");
  await page.getByLabel("Punto navegable en la escena").check();
  await page.keyboard.press("Escape");
  for (const scale of [1, 1.25, 1.5]) {
    await page
      .getByRole("button", { name: "Configuración", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog
      .getByLabel("Escala de interfaz")
      .selectOption(String(scale * 100));
    await dialog.getByText("Gráficos y rendimiento", { exact: true }).click();
    await dialog.getByLabel("Calidad del visor").selectOption("economy");
    const bounds = (await dialog.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(768);
    await page.screenshot({ path: `test-results/dialog-${scale}.png` });
    await page.keyboard.press("Escape");
  }
  expect(errors).toEqual([]);
});
