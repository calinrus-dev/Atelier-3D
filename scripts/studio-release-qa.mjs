import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile, cp } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
const expect = baseExpect.configure({ timeout: 60000 }),
  report = { version: "0.3.0", date: new Date().toISOString() };
let browser = await chromium.connectOverCDP("http://127.0.0.1:9224");
try {
  const p = browser.contexts()[0].pages()[0];
  p.setDefaultTimeout(30000);
  const base = JSON.parse(
    await readFile("examples/studio-native-qa.json", "utf8"),
  );
  await p.evaluate(async (id) => {
    const invoke = window.__TAURI_INTERNALS__.invoke,
      d = await invoke("read_project", { id });
    d.name = "Estudio · Ejemplo 0.3";
    d.id = "release-studio-0-3";
    d.modified = new Date().toISOString();
    await invoke("save_project", { document: d, thumbnail: null });
  }, base.projectId);
  report.projectId = "release-studio-0-3";
  await p.reload();
  await p
    .getByRole("button", { name: /Estudio · Ejemplo 0.3/ })
    .first()
    .click();
  await p.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await p.getByRole("button", { name: /Configurador web ↗/ }).click();
  await expect(p.frameLocator("iframe").locator("canvas")).toBeVisible();
  const folder = (
    await p.locator(".presentation-overlay header small").innerText()
  ).split(" · servidor local")[0];
  await cp(folder, "examples/publicacion-0.3", { recursive: true });
  const manifest = JSON.parse(
    await readFile(path.join(folder, "manifest.json"), "utf8"),
  );
  expect(manifest.runtimeVersion).toBe("0.3.0");
  expect(manifest.scene.nodes.filter((n) => n.catalogId)).toHaveLength(7);
  report.publication = folder;
  await p
    .getByRole("button", { name: "Volver al editor", exact: true })
    .click();
  await p.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await p.getByRole("button", { name: "Exportar PNG", exact: true }).click();
  await expect(
    p.getByText("PNG renderizado a la resolución de salida.", { exact: true }),
  ).toBeVisible();
  await cp(
    await p.locator(".output-result p").innerText(),
    "examples/studio-render.png",
  );
  await p.getByRole("button", { name: "Exportar MP4", exact: true }).click();
  await expect(
    p.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
  ).toBeVisible({ timeout: 240000 });
  const video = await p.locator(".output-result p").innerText();
  await cp(video, "examples/studio-recorrido.mp4");
  report.video = JSON.parse(
    await readFile(path.join(path.dirname(video), "verification.json"), "utf8"),
  );
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.locator(".brand.compact").click();
  await p
    .getByRole("button", { name: /Salón Serena · Demo verificada/ })
    .first()
    .click();
  await p.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await p.getByRole("button", { name: /Configurador web ↗/ }).click();
  await expect(p.frameLocator("iframe").locator("canvas")).toBeVisible();
  await p
    .frameLocator("iframe")
    .getByRole("button", { name: "Sillón Oliva", exact: true })
    .click();
  await expect(
    p
      .frameLocator("iframe")
      .getByRole("button", { name: "Sillón Oliva", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const legacy = (
    await p.locator(".presentation-overlay header small").innerText()
  ).split(" · servidor local")[0];
  await cp(legacy, "examples/publicacion-demo-0.3", { recursive: true });
  report.legacyVariant = true;
  await p
    .getByRole("button", { name: "Volver al editor", exact: true })
    .click();
  await p.locator(".brand.compact").click();
  await p
    .getByRole("button", { name: /Estudio · Ejemplo 0.3/ })
    .first()
    .click();
  await p.getByRole("button", { name: "Estancias", exact: true }).click();
  await browser.close();
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const web = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    errors = [],
    remote = [];
  web.on("pageerror", (e) => errors.push(e.message));
  web.on("request", (r) => {
    if (!/^http:\/\/127\.0\.0\.1|^blob:|^data:/.test(r.url()))
      remote.push(r.url());
  });
  await web.goto("http://127.0.0.1:4178/publicacion-0.3/");
  await expect(web.locator("canvas")).toBeVisible();
  const sofa = manifest.scene.nodes.find(
    (n) => n.catalogId === "sheenwoodleathersofa",
  );
  await web.getByLabel("Ver mueble", { exact: true }).selectOption(sofa.id);
  await expect(
    web.getByRole("button", { name: "Mueble", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await web.waitForTimeout(600);
  await web.screenshot({ path: "examples/published-product-0.3.png" });
  await web.getByLabel("Ver mueble", { exact: true }).selectOption("");
  await web.locator(".asset-credits summary").click();
  await expect(web.locator(".asset-credits")).toContainText("CC-BY-4.0");
  report.mobile = [];
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [768, 1024],
  ]) {
    await web.setViewportSize({ width, height });
    await web.waitForTimeout(150);
    expect(
      await web.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const canvas = await web.locator("canvas").boundingBox();
    expect(canvas.height).toBeGreaterThan(150);
    report.mobile.push({ width, height, canvas });
  }
  await web.setViewportSize({ width: 1440, height: 900 });
  await web.screenshot({ path: "examples/published-scene-0.3.png" });
  await web.goto("http://127.0.0.1:4178/publicacion-demo-0.3/");
  await expect(web.locator("canvas")).toBeVisible();
  await web.getByRole("button", { name: "Sillón Oliva", exact: true }).click();
  await expect(
    web.getByRole("button", { name: "Sillón Oliva", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await web.setContent(
    '<video muted controls src="http://127.0.0.1:4178/studio-recorrido.mp4"></video>',
  );
  await web.locator("video").evaluate((v) => v.play());
  await web.waitForFunction(
    () => document.querySelector("video").currentTime > 1,
  );
  report.playback = await web.locator("video").evaluate((v) => ({
    width: v.videoWidth,
    height: v.videoHeight,
    time: v.currentTime,
    readyState: v.readyState,
  }));
  execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", "examples/studio-recorrido.mp4", "-f", "null", "-"],
    { stdio: "pipe" },
  );
  report.decode = true;
  const png = await readFile("examples/studio-render.png");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1280, 720]);
  report.pngBytes = png.length;
  expect(errors).toEqual([]);
  expect(remote).toEqual([]);
  report.errors = errors;
  report.remoteRequests = remote;
  report.pass = true;
  console.log(JSON.stringify(report, null, 2));
} finally {
  await writeFile(
    "examples/release-0.3-qa.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
