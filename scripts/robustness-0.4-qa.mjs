import { chromium, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const native = process.argv.includes("--native");
const browser = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9224")
  : await chromium.launch({ channel: "msedge", headless: true });
const page = native
  ? browser.contexts()[0].pages()[0]
  : await browser.newPage({ viewport: { width: 1440, height: 960 } });
const helperBrowser = await chromium.launch({
  channel: "msedge",
  headless: true,
});
const helper = await helperBrowser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(30000);
const report = { version: "0.4.0", native, date: new Date().toISOString() };
const settle = () => page.waitForTimeout(700);
let projectId;
const projectTitle = "Pruebas de edición · Copia 0.4 " + Date.now();
const originalNavigation = native
  ? await page.evaluate(() => localStorage.getItem("atelier-navigation"))
  : null;
const read = async () =>
  native
    ? JSON.parse(
        await readFile(
          path.join(
            process.env.APPDATA,
            "local.atelier3d.desktop/projects",
            projectId + ".json",
          ),
          "utf8",
        ),
      )
    : page.evaluate(() =>
        JSON.parse(
          localStorage.getItem(
            Object.keys(localStorage).find((k) =>
              k.startsWith("atelier-project-"),
            ),
          ),
        ),
      );
const save = async () => {
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await settle();
  return read();
};
const matrices = (d) =>
  Object.fromEntries(d.nodes.map((n) => [n.id, n.matrix]));
const selectPair = async () => {
  await page
    .locator(".tree-node")
    .filter({ hasText: "Sofá Lino" })
    .first()
    .click();
  await page
    .locator(".tree-node")
    .filter({ hasText: "Mesa Arco" })
    .first()
    .click({ modifiers: ["Control"] });
  await expect(
    page.getByRole("heading", { name: "2 piezas seleccionadas", exact: true }),
  ).toBeVisible();
  await settle();
};
try {
  if (native) {
    if (await page.locator(".editor").count())
      await page.locator(".brand.compact").click();
    const d = JSON.parse(await readFile("examples/demo-project.json", "utf8"));
    d.id = "qa-robustness-0-4-" + Date.now();
    d.name = projectTitle;
    d.modified = new Date().toISOString();
    await page.evaluate(
      (document) =>
        window.__TAURI_INTERNALS__.invoke("save_project", {
          document,
          thumbnail: null,
        }),
      d,
    );
    await page.reload();
    await page
      .locator(".project-card")
      .filter({ hasText: projectTitle })
      .first()
      .click();
    projectId = d.id;
  } else {
    await page.goto("http://127.0.0.1:1420");
    await page.getByRole("button", { name: "Plantillas", exact: true }).click();
    await page.getByRole("button", { name: /Salón Serena/ }).click();
    await page.getByRole("button", { name: "Confirmar importación" }).click();
  }
  if (await page.locator(".library-drawer").count())
    await page
      .getByRole("button", { name: "Biblioteca de modelos", exact: true })
      .click();
  await page
    .getByRole("button", { name: "Configuración", exact: true })
    .click();
  await page.getByLabel("Al seleccionar en el gestor").selectOption("keep");
  await page.getByLabel("Mostrar todos los ejes de transformación").check();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("m");
  await helper.goto("http://127.0.0.1:1420/qa.html");
  await helper.waitForFunction(() => !!window.qa);
  const base = await save();
  await selectPair();
  const x = page.getByLabel("Centro X", { exact: true });
  const oldX = Number(await x.inputValue());
  await x.fill(String(oldX + 1));
  await x.press("Enter");
  await settle();
  const moved = await save();
  const ids = base.nodes
    .filter((n) => ["Sofá Lino", "Mesa Arco"].includes(n.name))
    .map((n) => n.id);
  for (const id of ids)
    expect(
      moved.nodes.find((n) => n.id === id).matrix[12] -
        base.nodes.find((n) => n.id === id).matrix[12],
    ).toBeCloseTo(1, 2);
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Control+z");
  await settle();
  expect(matrices(await save())).toEqual(matrices(base));
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Control+y");
  await settle();
  expect(matrices(await save())).toEqual(matrices(moved));
  report.multiEditUndoRedo = true;
  await selectPair();
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("1");
  await settle();
  const beforeDrag = await save();
  const box = await page.locator("canvas").boundingBox();
  const point = await helper.evaluate(
    async ({ d, ids, box }) => {
      const q = window.qa;
      const data = await (await fetch("/demo/salon.glb")).arrayBuffer();
      const cache = new q.AssetCache(async () => data);
      const built = await q.buildScene(d, cache);
      const bounds = new q.Box3();
      for (const id of ids) bounds.expandByObject(built.map.get(id));
      const center = bounds.getCenter(new q.Vector3());
      const c = new q.PerspectiveCamera(
        d.camera.fov,
        box.width / box.height,
        0.02,
        1000,
      );
      c.position.set(...d.camera.position);
      c.lookAt(...d.camera.target);
      c.updateMatrixWorld(true);
      const factor =
        ((center.distanceTo(c.position) *
          Math.min(1.9 * Math.tan((Math.PI * c.fov) / 360), 7)) /
          7) *
        0.85;
      const project = (v) => {
        v.project(c);
        return {
          x: box.x + ((v.x + 1) * box.width) / 2,
          y: box.y + ((1 - v.y) * box.height) / 2,
        };
      };
      const rotationStart = project(
        center
          .clone()
          .add(new q.Vector3(factor * Math.SQRT1_2, factor * Math.SQRT1_2, 0)),
      );
      const rotationEnd = project(
        center
          .clone()
          .add(new q.Vector3(-factor * 0.258819, factor * 0.965926, 0)),
      );
      center.x += factor * 0.8 * (c.position.x >= center.x ? 1 : -1);
      center.project(c);
      built.dispose();
      await cache.dispose();
      return {
        rotationStart,
        rotationEnd,
        x: box.x + ((center.x + 1) * box.width) / 2,
        y: box.y + ((1 - center.y) * box.height) / 2,
      };
    },
    { d: beforeDrag, ids, box },
  );
  await page.mouse.move(point.x, point.y);
  report.gizmoProbe = { point, box, camera: beforeDrag.camera };
  await page.mouse.down();
  await page.mouse.move(point.x + 65, point.y, { steps: 12 });
  await page.mouse.up();
  await settle();
  const dragged = await save();
  const dx = ids.map(
    (id) =>
      dragged.nodes.find((n) => n.id === id).matrix[12] -
      beforeDrag.nodes.find((n) => n.id === id).matrix[12],
  );
  expect(Math.abs(dx[0])).toBeGreaterThan(0.1);
  expect(dx[0]).toBeCloseTo(dx[1], 5);
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Control+z");
  await settle();
  expect(matrices(await save())).toEqual(matrices(beforeDrag));
  report.realGizmoDrag = true;
  await selectPair();
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 50, point.y, { steps: 12 });
  await page.keyboard.press("Escape");
  await page.mouse.move(point.x + 90, point.y, { steps: 4 });
  await page.mouse.up();
  await settle();
  expect(matrices(await save())).toEqual(matrices(beforeDrag));
  report.escapeRestoresExactMatrices = true;
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("e");
  await settle();
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x - 35, point.y, { steps: 10 });
  await page.mouse.up();
  await settle();
  const scaled = await save();
  for (const id of ids) {
    const a = beforeDrag.nodes.find((n) => n.id === id).matrix,
      b = scaled.nodes.find((n) => n.id === id).matrix;
    const ratios = [0, 4, 8].map(
      (i) =>
        Math.hypot(...b.slice(i, i + 3)) / Math.hypot(...a.slice(i, i + 3)),
    );
    expect(Math.abs(ratios[0] - 1)).toBeGreaterThan(0.02);
    expect(ratios[0]).toBeCloseTo(ratios[1], 5);
    expect(ratios[1]).toBeCloseTo(ratios[2], 5);
  }
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Control+z");
  await settle();
  expect(matrices(await save())).toEqual(matrices(beforeDrag));
  report.realUniformScale = true;
  await selectPair();
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("r");
  await settle();
  await page.mouse.move(point.rotationStart.x, point.rotationStart.y);
  await page.mouse.down();
  await page.mouse.move(point.rotationEnd.x, point.rotationEnd.y, {
    steps: 14,
  });
  await page.mouse.up();
  await settle();
  const rotated = await save();
  for (const id of ids)
    expect(rotated.nodes.find((n) => n.id === id).matrix).not.toEqual(
      beforeDrag.nodes.find((n) => n.id === id).matrix,
    );
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Control+z");
  await settle();
  expect(matrices(await save())).toEqual(matrices(beforeDrag));
  report.realRotation = true;
  await selectPair();
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("m");
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.keyboard.down("Alt");
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 55, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.up("Alt");
  await settle();
  await expect(
    page.getByRole("heading", { name: "2 piezas seleccionadas", exact: true }),
  ).toBeVisible();
  expect(matrices(await save())).toEqual(matrices(beforeDrag));
  report.orbitPreservesSelection = true;
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Control+d");
  await settle();
  const copies = await save();
  expect(copies.nodes.length).toBeGreaterThan(beforeDrag.nodes.length);
  expect(copies.nodes.filter((n) => n.name.endsWith(" · copia"))).toHaveLength(
    2,
  );
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Delete");
  await settle();
  expect(matrices(await save())).toEqual(matrices(beforeDrag));
  report.duplicateDeleteSelection = true;
  await page
    .locator(".tree-node")
    .filter({ hasText: "Mesa Arco" })
    .first()
    .click();
  const field = page.getByRole("textbox", { name: "Posición X", exact: true });
  await field.fill("2,25 m");
  await field.press("Enter");
  await settle();
  const expectedValue = await field.inputValue();
  const canvasBeforeLoss = await page.locator("canvas").screenshot();
  await page
    .locator("canvas")
    .evaluate((c) =>
      c.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext(),
    );
  await expect(
    page.getByRole("button", { name: "Reconstruir vista 3D" }),
  ).toBeVisible();
  await expect(field).toHaveValue(expectedValue);
  await page.getByRole("button", { name: "Reconstruir vista 3D" }).click();
  await expect(page.locator("canvas")).toBeVisible();
  // A visible empty canvas is insufficient evidence of graphics recovery.
  // This fixture's rendered room contains substantially more PNG detail than
  // its blank background; wait for that detail before recording evidence.
  await expect
    .poll(async () => (await page.locator("canvas").screenshot()).length)
    .toBeGreaterThan(canvasBeforeLoss.length * 0.6);
  await page.screenshot({
    path: `examples/${native ? "native" : "web"}-recovered.png`,
  });
  await expect(field).toHaveValue(expectedValue);
  report.webglRecoveryPreservesUnsavedEdit = true;
  const recovered = await save();
  expect(
    recovered.nodes.find((n) => n.name === "Mesa Arco").matrix[12],
  ).toBeCloseTo(2.25, 4);
  if (native) {
    await field.fill("2,5 m");
    await field.press("Enter");
    await settle();
    await save();
    const backup = JSON.parse(
      await readFile(
        path.join(
          process.env.APPDATA,
          "local.atelier3d.desktop/projects",
          projectId + ".json.bak",
        ),
        "utf8",
      ),
    );
    expect(
      backup.nodes.find((n) => n.name === "Mesa Arco").matrix[12],
    ).toBeCloseTo(2.25, 4);
    report.previousDocumentBackupRetained = true;
  }
  await page.locator(".brand.compact").click();
  await page
    .getByRole("button", {
      name: native ? new RegExp(projectTitle) : /Mi proyecto/,
    })
    .first()
    .click();
  await page
    .locator(".tree-node")
    .filter({ hasText: "Mesa Arco" })
    .first()
    .click();
  await expect(
    page.getByRole("textbox", { name: "Posición X", exact: true }),
  ).toHaveValue(native ? "2.5" : "2.25");
  await expect
    .poll(async () => (await page.locator("canvas").screenshot()).length)
    .toBeGreaterThan(canvasBeforeLoss.length * 0.6);
  report.reopened = true;
  await page.screenshot({
    path: `examples/${native ? "native" : "web"}-robustness.png`,
  });
  const expectedLoss =
    "Se perdió el contexto gráfico. Guarda el proyecto y reconstruye la vista.";
  expect(errors.filter((error) => error !== expectedLoss)).toEqual([]);
  report.injectedGraphicsErrors = errors;
  report.unexpectedErrors = [];
  await writeFile(
    `examples/${native ? "native" : "web"}-robustness-0.4-qa.json`,
    JSON.stringify(report, null, 2),
  );
  console.log(report);
} catch (error) {
  await page.screenshot({ path: "examples/robustness-0.4-failure.png" });
  throw error;
} finally {
  if (native)
    await page.evaluate(
      (v) =>
        v === null
          ? localStorage.removeItem("atelier-navigation")
          : localStorage.setItem("atelier-navigation", v),
      originalNavigation,
    );
  await helperBrowser.close();
  await browser.close();
}
