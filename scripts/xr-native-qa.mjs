import { chromium, expect as baseExpect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const expect = baseExpect.configure({ timeout: 30000 });
const native = await chromium.connectOverCDP("http://127.0.0.1:9224");
const p = native.contexts()[0].pages()[0];
p.setDefaultTimeout(30000);
const browser = await chromium.launch({ channel: "msedge", headless: true });
const report = {
  version: "0.5.0",
  date: new Date().toISOString(),
  errors: [],
  physicalSessionTested: false,
};
p.on("pageerror", (e) => report.errors.push(e.message));
try {
  if (await p.locator(".editor").count())
    await p.locator(".brand.compact").click();
  await p
    .getByRole("button", { name: /Piso · Ejemplo 0.5/ })
    .first()
    .click();
  report.native = await p.evaluate(async () => ({
    origin: location.origin,
    secure: isSecureContext,
    api: !!navigator.xr,
    supported:
      !!navigator.xr && (await navigator.xr.isSessionSupported("immersive-vr")),
    app: await window.__TAURI_INTERNALS__.invoke("app_info"),
  }));
  expect(report.native.app.version).toBe("0.5.0");
  expect(report.native.secure).toBe(true);
  expect(report.native.supported).toBe(false);
  await p.getByRole("tab", { name: "Vistas", exact: true }).click();
  await p.getByRole("button", { name: "Recorrer", exact: true }).click();
  await p.getByRole("button", { name: "VR", exact: true }).click();
  const message = p.locator(".viewport-message");
  await expect(message).toContainText(
    "El contexto es seguro y WebXR está disponible",
  );
  await p
    .getByRole("button", { name: "Volver a comprobar", exact: true })
    .click();
  await expect(message).toContainText("no detecta una sesión VR");
  report.retry = true;
  await p.screenshot({
    path: "examples/apartment-0.5/native-xr-diagnosis.png",
  });
  await p
    .getByRole("button", { name: "Abrir en navegador", exact: true })
    .click();
  await expect(p.locator(".presentation-overlay iframe")).toBeVisible();
  const frame = p.locator(".presentation-overlay iframe");
  const url = await frame.getAttribute("src");
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//);
  expect(await frame.getAttribute("allow")).toContain("xr-spatial-tracking");
  await expect(p.getByText(/Mantén Atelier abierto/)).toBeVisible();
  report.externalLaunchCommand = true;
  const external = await browser.newPage();
  external.on("pageerror", (e) => report.errors.push(e.message));
  await external.goto(url);
  await expect(external.locator("canvas")).toBeVisible();
  report.browser = await external.evaluate(() => ({
    secure: isSecureContext,
    api: !!navigator.xr,
  }));
  expect(report.browser.secure).toBe(true);
  await external.getByRole("button", { name: "Recorrer", exact: true }).click();
  await expect(external.getByLabel("Altura de ojos")).toBeVisible();
  await p
    .getByRole("button", { name: "Volver al editor", exact: true })
    .click();
  expect((await fetch(url)).status).toBe(200);
  report.survivesReturnToEditor = true;
  // Opening and closing a separate media preview must not stop the external scene.
  const media = await p.evaluate(async () => {
    const invoke = window.__TAURI_INTERNALS__.invoke;
    const entries = await invoke("output_list");
    const item = entries.find(
      (e) => e.projectId === "example-apartment-0-5" && e.kind === "mp4",
    );
    if (!item) throw Error("Missing native MP4 fixture");
    return invoke("output_preview", { id: item.id });
  });
  expect((await fetch(media)).status).toBe(200);
  await p.evaluate(() => window.__TAURI_INTERNALS__.invoke("preview_stop"));
  await external.reload();
  await expect(external.locator("canvas")).toBeVisible();
  report.survivesMediaPreview = true;
  expect(
    await p.evaluate(async () => {
      try {
        await window.__TAURI_INTERNALS__.invoke("preview_open_browser");
        return "unexpected success";
      } catch (e) {
        return String(e);
      }
    }),
  ).toContain("Abre primero una publicación");
  report.closedPreviewRejected = true;
  await p.getByRole("button", { name: "Cerrar aviso VR", exact: true }).click();
  await p
    .locator(".scene-viewport")
    .getByRole("button", { name: "Escena", exact: true })
    .click();
  expect(report.errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.failure = String(e);
  await p
    .screenshot({ path: "examples/apartment-0.5/native-xr-failure.png" })
    .catch(() => {});
  throw e;
} finally {
  await writeFile(
    "examples/xr-native-0.5-qa.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
  await native.close();
}
console.log(report);
