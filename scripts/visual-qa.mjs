import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const native = process.argv.includes("--native");
const browser = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9224")
  : await chromium.launch({ channel: "msedge", headless: true });
const page = native
  ? browser.contexts()[0].pages()[0]
  : await browser.newPage({ viewport: { width: 1440, height: 940 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(30000);
const settled = () =>
  page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
const theme = async (value) => {
  await page.getByRole("button", { name: "Vista", exact: true }).click();
  await page.getByLabel("Tema", { exact: true }).selectOption(value);
  await page.keyboard.press("Escape");
  await settled();
};
const report = { native, date: new Date().toISOString() };
try {
  if (!native) await page.goto("http://127.0.0.1:1420");
  if (!(await page.locator(".editor").count())) {
    await page
      .getByRole("button", {
        name: native ? /Salón Serena · Demo verificada/ : /Salón Serena/,
      })
      .first()
      .click();
    if (!native)
      await page.getByRole("button", { name: "Confirmar importación" }).click();
  }
  await settled();
  if (await page.getByRole("dialog").isVisible())
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  if (!(await page.locator(".library-drawer").count()))
    await page
      .getByRole("button", { name: "Biblioteca de modelos", exact: true })
      .click();
  await page
    .locator(".tree-node")
    .filter({ hasText: "Sofá Lino" })
    .first()
    .click();
  await page.keyboard.press("r");
  await expect(
    page.getByRole("button", { name: "Girar", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("e");
  await expect(
    page.getByRole("button", { name: "Tamaño", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("m");
  await expect(
    page.getByRole("button", { name: "Mover", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("b");
  await expect(page.locator(".library-drawer")).toHaveCount(0);
  await page.keyboard.press("b");
  await expect(page.locator(".library-drawer")).toBeVisible();
  await page.keyboard.press("Shift+f");
  await expect(page.locator(".hierarchy")).toBeHidden();
  await page.keyboard.press("Shift+f");
  await expect(page.locator(".hierarchy")).toBeVisible();
  await page.keyboard.press("F1");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  report.shortcuts = true;
  await page.getByRole("button", { name: "Vista", exact: true }).click();
  await page
    .getByLabel("Escala de interfaz", { exact: true })
    .selectOption("125");
  await page
    .getByLabel("Mostrar cuadrícula del suelo", { exact: true })
    .uncheck();
  await settled();
  await page.screenshot({
    path: `examples/${native ? "native" : "web"}-barra-vista.png`,
  });
  await page
    .getByLabel("Escala de interfaz", { exact: true })
    .selectOption("100");
  await page.keyboard.press("Escape");
  report.viewSettings = true;
  await theme("dark");
  await page.locator(".lighting-control summary").click();
  await page
    .getByRole("button", { name: "Fondo Grafito", exact: true })
    .click();
  await page
    .getByLabel("Iluminación de estudio", { exact: true })
    .selectOption("0.75");
  await settled();
  await page.screenshot({
    path: `examples/${native ? "native" : "web"}-ambiente-oscuro.png`,
  });
  await page.locator(".lighting-control summary").click();
  const fixed = () =>
    page.evaluate(() =>
      Object.fromEntries(
        [
          ".topbar",
          ".toolbar",
          ".viewport",
          ".library-drawer",
          ".statusbar",
        ].map((s) => {
          const r = document.querySelector(s).getBoundingClientRect();
          return [s, { x: r.x, y: r.y, w: r.width, h: r.height }];
        }),
      ),
    );
  const before = await fixed();
  for (const selector of [".tree", ".inspector"]) {
    const region = page.locator(selector);
    await region.hover();
    await page.mouse.wheel(0, 25000);
    await expect
      .poll(() =>
        region.evaluate((e) =>
          Math.abs(e.scrollHeight - e.clientHeight - e.scrollTop),
        ),
      )
      .toBeLessThan(2);
    await page.mouse.wheel(0, 25000);
    await expect.poll(fixed).toEqual(before);
  }
  expect(
    await page.evaluate(() => ({
      x: scrollX,
      y: scrollY,
      body: document.body.scrollTop,
    })),
  ).toEqual({ x: 0, y: 0, body: 0 });
  report.panelScrollContained = true;
  await page.locator(".inspector").evaluate((e) => (e.scrollTop = 0));
  await settled();
  await page.screenshot({
    path: `examples/${native ? "native" : "web"}-editor-refinado.png`,
  });
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await settled();
  expect(
    await page
      .locator(".dialog-overlay")
      .evaluate((e) => getComputedStyle(e).backdropFilter),
  ).toContain("blur");
  await page.screenshot({
    path: `examples/${native ? "native" : "web"}-dialogo-blur.png`,
  });
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await theme("light");
  await page.locator(".lighting-control summary").click();
  await page.getByRole("button", { name: "Fondo Arena", exact: true }).click();
  await page
    .getByLabel("Iluminación de estudio", { exact: true })
    .selectOption("0.9");
  await page.locator(".lighting-control summary").click();
  await page.locator(".inspector").evaluate((e) => (e.scrollTop = 0));
  await settled();
  await page.screenshot({
    path: `examples/${native ? "native" : "web"}-editor-calido.png`,
  });
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Presentar", exact: true }).click();
  await expect(page.locator(".configurator canvas")).toBeVisible();
  await page
    .getByRole("button", { name: "Volver al editor", exact: true })
    .click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  expect(
    await page
      .getByRole("dialog")
      .evaluate((e) => getComputedStyle(e).animationName),
  ).toBe("none");
  report.reducedMotion = true;
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await theme("dark");
  await page.locator(".lighting-control summary").click();
  await page
    .getByRole("button", { name: "Fondo Grafito", exact: true })
    .click();
  await page.locator(".lighting-control summary").click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await page.locator(".brand.compact").click();
  await page
    .getByRole("button", {
      name: native ? /Salón Serena · Demo verificada/ : /Mi proyecto/,
    })
    .first()
    .click();
  await page.locator(".lighting-control summary").click();
  await expect(
    page.getByRole("button", { name: "Fondo Grafito", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByLabel("Iluminación de estudio", { exact: true }),
  ).toHaveValue("0.9");
  report.lightingReopened = true;
  await page
    .getByRole("button", { name: "Fondo Automático", exact: true })
    .click();
  await page.locator(".lighting-control summary").click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  expect(errors).toEqual([]);
  report.errors = errors;
  await writeFile(
    `examples/${native ? "native" : "web"}-visual-qa.json`,
    JSON.stringify(report, null, 2),
  );
  console.log(report);
} finally {
  await browser.close();
}
