import { chromium, expect as baseExpect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const native = process.argv.includes("--native"),
  expect = baseExpect.configure({ timeout: 30000 }),
  b = native
    ? await chromium.connectOverCDP("http://127.0.0.1:9224")
    : await chromium.launch({ channel: "msedge", headless: true }),
  p = native
    ? b.contexts()[0].pages()[0]
    : await b.newPage({ viewport: { width: 1440, height: 960 } }),
  report = { native, date: new Date().toISOString() },
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(30000);
const field = async (label, value) => {
  const f = p.getByRole("textbox", { name: label, exact: true });
  await f.fill(value);
  await f.press("Enter");
};
const save = async () => {
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  return p.evaluate(async (n) => {
    if (n) {
      const list = await window.__TAURI_INTERNALS__.invoke("recent_projects");
      return window.__TAURI_INTERNALS__.invoke("read_project", {
        id: list[0].id,
      });
    }
    const list = JSON.parse(localStorage.getItem("atelier-recents"));
    return JSON.parse(localStorage.getItem("atelier-project-" + list[0].id));
  }, native);
};
try {
  if (!native) await p.goto("http://127.0.0.1:1420");
  if (await p.locator(".editor").count())
    await p.locator(".brand.compact").click();
  await p.getByRole("button", { name: "Mis catálogos", exact: true }).click();
  await p.getByLabel("Incluir Butaca", { exact: true }).check();
  await p.getByLabel("Incluir Mesa de centro", { exact: true }).check();
  const cname = `QA colección ${native ? "nativa" : "web"} ${Date.now()}`;
  await p.getByLabel("Nombre del catálogo").fill(cname);
  await p
    .getByRole("button", { name: "Crear catálogo personal", exact: true })
    .click();
  await expect(p.locator(".collection-grid article")).toHaveCount(2);
  report.globalCatalog = true;
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.locator(".template-card").first().click();
  await expect(
    p.locator(".tree-node").filter({ hasText: "Planta grande" }),
  ).toBeVisible();
  await p.locator(".project-title input").fill("QA Interacción · Copia");
  const base = await save();
  report.projectId = base.id;
  await p.getByRole("button", { name: /^Catálogo/ }).click();
  await p
    .getByRole("button", {
      name: "Catálogos personales, de proyecto y recursos…",
      exact: true,
    })
    .click();
  await p
    .getByLabel("Origen del catálogo")
    .selectOption({ label: `Personal · ${cname}` });
  await p
    .getByRole("button", { name: "Seleccionar todos", exact: true })
    .click();
  await p.getByLabel("Nombre del catálogo").fill("Selección de este salón");
  await p
    .getByRole("button", { name: "Copiar al proyecto", exact: true })
    .click();
  await expect(p.locator(".collection-grid article")).toHaveCount(2);
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  const local = await save();
  expect(local.catalogs[0].items).toHaveLength(2);
  report.projectCatalog = true;
  const plant = base.nodes.find((n) => n.name === "Planta grande");
  await p.locator(".tree-node").filter({ hasText: "Planta grande" }).click();
  await p.locator(".scene-viewport").focus();
  await p.keyboard.press("Alt+ArrowRight");
  const shifted = await save();
  expect(
    shifted.nodes.find((n) => n.id === plant.id).matrix[12] - plant.matrix[12],
  ).toBeCloseTo(0.1, 4);
  await p.locator(".scene-viewport").focus();
  await p.keyboard.press("]");
  const rotated = await save();
  expect(rotated.nodes.find((n) => n.id === plant.id).matrix).not.toEqual(
    shifted.nodes.find((n) => n.id === plant.id).matrix,
  );
  await field("Posición X", "20");
  await expect(
    p.getByRole("textbox", { name: "Posición X", exact: true }),
  ).toHaveAttribute("aria-invalid", "true");
  const rejected = await save();
  expect(rejected.nodes.find((n) => n.id === plant.id).matrix).toEqual(
    rotated.nodes.find((n) => n.id === plant.id).matrix,
  );
  report.shortcutsAndLimits = true;
  await p
    .locator(".tree-node")
    .filter({ hasText: "Mesa de centro" })
    .click({ button: "right" });
  await p
    .getByRole("menuitem", { name: "Sustituir desde catálogo…", exact: true })
    .click();
  await p.getByLabel("Buscar en catálogos").fill("Mesa de centro");
  await p
    .locator(".collection-grid")
    .getByRole("button", { name: "Usar esta pieza", exact: true })
    .click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  const replaced = await save(),
    table = base.nodes.find((n) => n.name === "Mesa de centro");
  expect(replaced.nodes.find((n) => n.id === table.id).catalogId).toBe(
    "kenney-tableCoffee",
  );
  expect(replaced.nodes.find((n) => n.id === table.id).parentId).toBe(
    table.parentId,
  );
  report.replacement = true;
  await p.locator(".scene-viewport").focus();
  await p.keyboard.press("Control+d");
  await expect(
    p.locator(".tree-node").filter({ hasText: "Mesa de centro · copia" }),
  ).toBeVisible();
  const duplicated = await save();
  const copy = duplicated.nodes.find(
    (n) => n.name === "Mesa de centro · copia",
  );
  expect(
    Math.hypot(
      copy.matrix[12] - table.matrix[12],
      copy.matrix[14] - table.matrix[14],
    ),
  ).toBeGreaterThan(0.5);
  report.duplicateFreePosition = true;
  await p.locator(".scene-viewport").focus();
  await p.keyboard.press("Delete");
  await expect(
    p.locator(".tree-node").filter({ hasText: "Mesa de centro · copia" }),
  ).toHaveCount(0);
  await p.screenshot({
    path: `examples/workspace-${native ? "native" : "web"}.png`,
  });
  if (native) {
    await p.getByRole("button", { name: "Exportar ↗", exact: true }).click();
    await p.getByRole("button", { name: "Exportar PNG", exact: true }).click();
    await expect(
      p.getByText("PNG renderizado a la resolución de salida.", {
        exact: true,
      }),
    ).toBeVisible();
    await p
      .getByRole("button", { name: "Historial de exportaciones…", exact: true })
      .click();
    await expect(p.locator(".output-list article")).toHaveCount(1);
    await p.locator(".output-info input").fill("Imagen QA para eliminar");
    await p.locator(".output-info input").press("Enter");
    await p.getByRole("button", { name: "Ver", exact: true }).click();
    await expect(p.locator(".output-media img")).toBeVisible();
    await expect
      .poll(() =>
        p.locator(".output-media img").evaluate((i) => i.naturalWidth),
      )
      .toBe(1280);
    await p.getByRole("button", { name: "Eliminar", exact: true }).click();
    await p
      .getByRole("button", { name: "Eliminar archivo", exact: true })
      .click();
    await expect(p.locator(".output-list article")).toHaveCount(0);
    report.historyRenamePreviewDelete = true;
    await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  }
  expect(errors).toEqual([]);
  report.pass = true;
  report.errors = errors;
  console.log(JSON.stringify(report, null, 2));
} catch (e) {
  report.error = String(e);
  await p.screenshot({ path: "examples/workspace-failure.png" });
  throw e;
} finally {
  await writeFile(
    `examples/workspace-${native ? "native" : "web"}-qa.json`,
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
