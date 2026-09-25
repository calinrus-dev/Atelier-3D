import { chromium, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
const native = await chromium.connectOverCDP("http://127.0.0.1:9224");
const desktop = native.contexts()[0].pages()[0];
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];
desktop.on("pageerror", (e) => errors.push(e.message));
try {
  if (await desktop.locator(".editor").count())
    await desktop.locator(".brand.compact").click();
  const data = (
    await readFile("Selector Starly/public/models/library/comedor.glb")
  ).toString("base64");
  const hash = await desktop.evaluate(
    (data) => window.__TAURI_INTERNALS__.invoke("store_asset", { data }),
    data,
  );
  const fixturePage = await browser.newPage();
  await fixturePage.goto("http://127.0.0.1:1420/qa.html");
  await fixturePage.waitForFunction(() => !!window.qa);
  const doc = await fixturePage.evaluate(
    async ({ hash, data }) => {
      const q = window.qa;
      const buffer = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
      const loaded = await q.loadGLB(buffer);
      const d = q.newProject("Prueba Meshopt · Selector");
      d.id = "qa-meshopt";
      d.resources[hash] = { name: "comedor.glb", bytes: buffer.byteLength };
      d.nodes = q.importNodes(loaded.root, hash);
      d.camera = q.fitCamera(loaded.root);
      return d;
    },
    { hash, data },
  );
  await desktop.evaluate(
    (document) =>
      window.__TAURI_INTERNALS__.invoke("save_project", {
        document,
        thumbnail: null,
      }),
    doc,
  );
  await desktop.reload();
  await desktop
    .getByRole("button", { name: /Prueba Meshopt · Selector/ })
    .first()
    .click();
  await expect(desktop.locator("canvas")).toBeVisible();
  await desktop.waitForTimeout(2500);
  await expect(desktop.locator("canvas")).toBeVisible();
  expect(errors).toEqual([]);
  await desktop.screenshot({ path: "examples/native-meshopt.png" });
  await writeFile(
    "examples/native-meshopt-qa.json",
    JSON.stringify(
      {
        native: true,
        nodes: doc.nodes.length,
        source: "Selector Starly/public/models/library/comedor.glb",
        errors,
      },
      null,
      2,
    ),
  );
  console.log(
    "Meshopt nativo OK",
    doc.nodes.length,
    "nodos, sin errores de arranque",
  );
  await desktop.locator(".brand.compact").click();
} finally {
  await browser.close();
  await native.close();
}
