import metadata from "../package.json" with { type: "json" };
import { chromium, expect as baseExpect } from "@playwright/test";
import { writeFile, mkdir } from "node:fs/promises";
const expect = baseExpect.configure({ timeout: 30000 }),
  browser = await chromium.connectOverCDP("http://127.0.0.1:9224"),
  page = browser.contexts()[0].pages()[0];
const invoke = (command, args = {}) =>
  page.evaluate(
    ({ command, args }) => window.__TAURI_INTERNALS__.invoke(command, args),
    { command, args },
  );
const report = { version: metadata.version, errors: [] };
page.on("pageerror", (e) => report.errors.push(e.message));
try {
  await mkdir("test-results/native", { recursive: true });
  const back = page.getByRole("button", {
    name: "Volver al editor",
    exact: true,
  });
  if (await back.isVisible()) await back.click();
  await page.keyboard.press("Escape");
  await page
    .locator(".scene-viewport .view-switch")
    .getByRole("button", { name: "Escena", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Encuadrar toda la escena", exact: true })
    .click();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await page.getByRole("button", { name: /Foto HD/ }).click();
  const dialog = page.getByRole("dialog", { name: "Foto HD", exact: true });
  await dialog.locator(".photo-panel select").nth(0).selectOption("1920x1080");
  await dialog.locator(".photo-panel select").nth(1).selectOption("5");
  await dialog
    .getByRole("button", { name: "Capturar foto HD", exact: true })
    .click();
  console.log("Foto HD: preparación y acumulación en GPU");
  await expect(
    dialog.getByRole("button", { name: "Guardar PNG", exact: true }),
  ).toBeEnabled({ timeout: 180000 });
  report.firstProgress = await dialog.locator(".photo-progress").innerText();
  await dialog
    .getByRole("button", { name: "Continuar refinando", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Guardar PNG", exact: true }),
  ).toBeEnabled({ timeout: 180000 });
  report.refinedProgress = await dialog.locator(".photo-progress").innerText();
  await dialog
    .getByRole("button", { name: "Guardar PNG", exact: true })
    .click();
  await expect(
    dialog.getByText("Foto PNG guardada en el historial de exportaciones.", {
      exact: true,
    }),
  ).toBeVisible({ timeout: 60000 });
  const output = (await invoke("output_list")).find(
    (o) => o.kind === "png" && o.render?.engine === "path-tracing",
  );
  if (!output) throw Error("No se registró el PNG");
  const url = await invoke("output_preview", { id: output.id }),
    bytes = Buffer.from(await (await fetch(url)).arrayBuffer());
  expect(bytes.readUInt32BE(16)).toBe(1920);
  expect(bytes.readUInt32BE(20)).toBe(1080);
  await writeFile("test-results/native/photo-hd.png", bytes);
  await invoke("preview_stop");
  report.render = output.render;
  report.outputId = output.id;
  await page.screenshot({ path: "test-results/native/photo-panel.png" });
  await dialog
    .getByRole("button", { name: "Nueva captura", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Guardar PNG", exact: true }),
  ).toBeDisabled();
  await dialog
    .getByRole("button", { name: "Capturar foto HD", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(
    dialog.getByRole("button", { name: "Nueva captura", exact: true }),
  ).toBeEnabled({ timeout: 90000 });
  report.cancelAndRelease = true;
  await page.keyboard.press("Escape");
  expect(report.errors).toEqual([]);
  report.pass = true;
  console.log({ pass: true, render: report.render });
} catch (e) {
  report.failure = String(e);
  console.log(report.failure);
  throw e;
} finally {
  await writeFile(
    ".local-test/photo-native.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
