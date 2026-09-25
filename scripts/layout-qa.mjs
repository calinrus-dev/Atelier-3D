import { chromium, expect as baseExpect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const native = process.argv.includes("--native"),
  expect = baseExpect.configure({ timeout: 30000 });
const b = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9224")
  : await chromium.launch({ channel: "msedge", headless: true });
const p = native
  ? b.contexts()[0].pages()[0]
  : await b.newPage({ viewport: { width: 1036, height: 563 } });
const report = {
    version: "0.3.1",
    native,
    date: new Date().toISOString(),
    layouts: [],
  },
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(30000);
let originalAppearance;
const close = () =>
  p.getByRole("button", { name: "Cerrar", exact: true }).click();
const scale = async (value) => {
  await p.getByRole("button", { name: "Configuración", exact: true }).click();
  await p.getByLabel("Escala de interfaz", { exact: true }).selectOption(value);
  await close();
};
const visibleRect = async (locator) => {
  const r = await locator.boundingBox(),
    size = await p.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  expect(r).not.toBeNull();
  expect(r.y).toBeGreaterThanOrEqual(0);
  expect(r.y + r.height).toBeLessThanOrEqual(size.height + 1);
  expect(r.x + r.width).toBeLessThanOrEqual(size.width + 1);
  return r;
};
try {
  if (!native) await p.goto("http://127.0.0.1:1420");
  if (native)
    originalAppearance = await p.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke("appearance_read"),
    );
  if (await p.locator(".editor").count())
    await p.locator(".brand.compact").click();
  await expect(
    p.getByRole("heading", { name: "Tus proyectos", exact: true }),
  ).toBeVisible();
  await expect(p.locator(".template-card")).toHaveCount(0);
  await visibleRect(
    p.getByRole("button", { name: "Nuevo proyecto", exact: true }),
  );
  const header = await p.locator(".home-header").boundingBox(),
    intro = await p.locator(".home-intro").boundingBox();
  expect(intro.y - header.height).toBeLessThan(35);
  await scale("100");
  await p.screenshot({
    path: `examples/home-projects-${native ? "native" : "web"}-0.3.1.png`,
  });
  await p.getByRole("button", { name: "Plantillas", exact: true }).click();
  await expect(p.locator(".project-card")).toHaveCount(0);
  await expect(p.locator(".template-card")).toHaveCount(7);
  await p.screenshot({
    path: `examples/home-templates-${native ? "native" : "web"}-0.3.1.png`,
  });
  await p.locator(".template-card").first().click();
  await expect(
    p.locator(".tree-node").filter({ hasText: "Sofá de madera" }),
  ).toBeVisible();
  const projectName = `QA Interfaz ${Date.now()}`;
  await p.locator(".project-title input").fill(projectName);
  await expect(p.locator(".camera-extras")).toHaveCount(0);
  const openMenus = () => p.locator(".command-popover:popover-open");
  await p.getByRole("button", { name: "Ambiente", exact: true }).click();
  await expect(openMenus()).toHaveCount(1);
  await p.getByLabel("Iluminación de estudio").selectOption("0.75");
  await p.getByRole("button", { name: "Propuestas", exact: true }).click();
  await expect(openMenus()).toHaveCount(1);
  await expect(p.getByLabel("Iluminación de estudio")).not.toBeVisible();
  await p
    .getByRole("button", { name: "Guardar propuesta", exact: true })
    .click();
  await p.getByRole("button", { name: "Propuesta A", exact: true }).click();
  await expect(
    p.getByRole("button", { name: "Actual", exact: true }),
  ).toBeVisible();
  await p.getByRole("button", { name: "Actual", exact: true }).click();
  await p.keyboard.press("Escape");
  await expect(openMenus()).toHaveCount(0);
  await p
    .getByRole("button", { name: "Añadir a la escena", exact: true })
    .click();
  await p.getByRole("button", { name: "Ambiente", exact: true }).click();
  await expect(openMenus()).toHaveCount(1);
  await p.getByRole("button", { name: "Configuración", exact: true }).click();
  await expect(openMenus()).toHaveCount(0);
  await close();
  report.exclusiveMenus = true;
  await p.getByRole("tab", { name: "Edición", exact: true }).focus();
  await p.keyboard.press("ArrowRight");
  await expect(
    p.getByRole("tab", { name: "Estancia", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  for (const value of ["100", "125", "175"]) {
    await scale(value);
    await p
      .getByRole("button", { name: "Añadir estancia", exact: true })
      .click();
    const submit = p.getByRole("button", {
      name: "Crear estancia",
      exact: true,
    });
    await p.locator(".dialog").evaluate(async (el) => {
      await Promise.all(el.getAnimations().map((a) => a.finished));
    });
    const before = await visibleRect(submit);
    await visibleRect(p.getByRole("button", { name: "Cerrar", exact: true }));
    await p.locator(".dialog-body").evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    const after = await visibleRect(submit);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
    const body = await p.locator(".dialog-body").evaluate((e) => ({
      client: e.clientHeight,
      scroll: e.scrollHeight,
      left: e.scrollLeft,
    }));
    report.layouts.push({ scale: value, submit: after, body });
    await p.screenshot({
      path: `examples/room-${native ? "native" : "web"}-${value}-0.3.1.png`,
    });
    if (value === "100") {
      await submit.click();
      await expect(p.locator(".dialog")).toHaveCount(0);
    } else await close();
  }
  await scale("auto");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await p.reload();
  await p.getByRole("button", { name: "Configuración", exact: true }).click();
  await expect(p.getByLabel("Escala de interfaz")).toHaveValue("auto");
  await close();
  report.scalePersistence = true;
  // Find only the unique QA project. Never mutate the user's projects.
  await p.getByLabel("Buscar proyectos").fill(projectName);
  await expect(p.locator(".project-entry")).toHaveCount(1);
  await p.locator(".project-card").click({ button: "right" });
  await p.getByRole("button", { name: "Renombrar…", exact: true }).click();
  await p
    .getByLabel("Nuevo nombre del proyecto")
    .fill(projectName + " renombrado");
  await p.getByRole("button", { name: "Guardar nombre", exact: true }).click();
  await expect(p.locator(".project-card h3")).toHaveText(
    projectName + " renombrado",
  );
  await p.getByRole("button", { name: /^Opciones de/ }).click();
  await p
    .getByRole("button", { name: "Duplicar proyecto", exact: true })
    .click();
  await expect(p.locator(".project-entry")).toHaveCount(2);
  const copy = p.locator(".project-entry").filter({ hasText: "· copia" });
  await copy.getByRole("button", { name: /^Opciones de/ }).click();
  await p
    .getByRole("button", { name: "Eliminar proyecto…", exact: true })
    .click();
  await p.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(p.locator(".project-entry")).toHaveCount(2);
  await copy.getByRole("button", { name: /^Opciones de/ }).click();
  await p
    .getByRole("button", { name: "Eliminar proyecto…", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Eliminar proyecto", exact: true })
    .click();
  await expect(p.locator(".project-entry")).toHaveCount(1);
  await p.locator(".project-card").click();
  await expect(p.locator(".tree-node")).not.toHaveCount(0);
  report.projectActions = true;
  await scale("100");
  await p.getByRole("tab", { name: "Edición", exact: true }).click();
  await p.screenshot({
    path: `examples/ribbon-${native ? "native" : "web"}-0.3.1.png`,
  });
  report.viewport = await p.locator(".scene-viewport canvas").boundingBox();
  expect(report.viewport.height).toBeGreaterThan(250);
  await p.getByRole("button", { name: /^Catálogo/ }).click();
  await expect(p.locator(".catalog-card img").first()).toBeVisible();
  await visibleRect(p.locator(".catalog-grid"));
  await close();
  await p.getByRole("tab", { name: "Vistas", exact: true }).click();
  await p
    .getByRole("button", { name: "Comparar modelos", exact: true })
    .click();
  await expect(p.locator(".comparison-pane canvas")).toHaveCount(2);
  await close();
  await p.getByRole("tab", { name: "Vídeo", exact: true }).click();
  await p
    .getByRole("button", { name: "Secuencia de vídeo…", exact: true })
    .click();
  await visibleRect(
    p.getByRole("button", { name: "Exportar secuencia…", exact: true }),
  );
  await close();
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  report.errors = errors;
  expect(errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.error = String(e);
  await p.screenshot({ path: "examples/layout-failure.png" });
  throw e;
} finally {
  if (native && originalAppearance)
    await p.evaluate(async (a) => {
      await window.__TAURI_INTERNALS__.invoke("appearance_save", a);
      localStorage.setItem(
        "atelier-scale",
        a.scale === 0 ? "auto" : String(a.scale),
      );
    }, originalAppearance);
  await writeFile(
    `examples/layout-${native ? "native" : "web"}-0.3.1-qa.json`,
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
