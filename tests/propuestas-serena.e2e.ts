import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

test.beforeEach(async ({ page }) => {
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: "Plantillas", exact: true }).click();
  await page.getByRole("button", { name: /Salón Serena/ }).click();
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  await expect(
    page.getByRole("button", { name: /Sofá Lino/ }).first(),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.locator("main.viewport canvas")).toBeVisible({
    timeout: 30000,
  });
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const api = (
            window as unknown as {
              atelierAutomation: {
                snapshot(): Promise<{ diagnostic: { loaded: boolean } }>;
              };
            }
          ).atelierAutomation;
          return (await api.snapshot()).diagnostic.loaded;
        }),
      { timeout: 30000 },
    )
    .toBe(true);
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test("Salón Serena abre las dos alternativas y compara sus importes desde el editor", async ({
  page,
}, testInfo) => {
  await page.screenshot({ path: testInfo.outputPath("salon-serena.png") });
  await page.getByRole("button", { name: "Propuestas", exact: true }).click();
  await page
    .getByRole("button", { name: /Comparar y gestionar escenarios/ })
    .click();
  const dialog = page.getByRole("dialog", { name: "Escenarios" });
  const summary = dialog.locator(".budget-comparison");
  await expect(
    summary.getByText("Presupuesto por estancia", { exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await expect(
    summary.getByRole("columnheader", { name: "Lino natural" }),
  ).toBeVisible();
  await expect(
    summary.getByRole("columnheader", { name: "Terciopelo verde" }),
  ).toBeVisible();
  const amounts = summary
    .getByRole("row", { name: /Total con impuestos/ })
    .getByRole("cell");
  const euros = new Intl.NumberFormat("es", {
    style: "currency",
    currency: "EUR",
  });
  await expect(amounts).toHaveText(
    [1450, 1720, 270].map((n) => euros.format(n)),
  );
  await page.screenshot({ path: testInfo.outputPath("comparador-serena.png") });
  await dialog
    .getByRole("combobox", { name: /^Izquierda/ })
    .selectOption({ label: "Terciopelo verde" });
  await dialog
    .getByRole("combobox", { name: /^Derecha/ })
    .selectOption({ label: "Lino natural" });
  await expect(amounts).toHaveText(
    [1720, 1450, -270].map((n) => euros.format(n)),
    { timeout: 30000 },
  );
});

test("Salón Serena publica la oferta y recupera la elección para entregar su PDF y CSV", async ({
  page,
}) => {
  // Publication builds both alternatives, then the viewer loads the chosen geometry.
  test.setTimeout(240000);
  await page.getByRole("button", { name: "Exportar ↗" }).click();
  await page.getByLabel("Publicar propuestas con precios").check();
  await page.getByLabel("Nombre del estudio").fill("Estudio Serena");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Presentar", exact: true }).click();
  await expect(page.getByText("Estudio Serena", { exact: true })).toBeVisible({
    timeout: 60000,
  });
  await page
    .getByRole("combobox", { name: /^Propuesta para elegir/ })
    .selectOption({ label: "Terciopelo verde" });
  const choose = page.getByRole("button", { name: "Descargar mi elección" });
  await expect(choose).toBeEnabled({ timeout: 30000 });
  const [receipt] = await Promise.all([
    page.waitForEvent("download"),
    choose.click(),
  ]);
  const file = await receipt.path();
  expect(file).toBeTruthy();
  const bytes = await readFile(file!);
  const choice = JSON.parse(bytes.toString("utf8"));
  expect(choice).toMatchObject({
    format: "atelier-client-choice",
    version: 1,
    label: "Terciopelo verde",
    currency: "EUR",
    total: 1720,
    projectId: expect.any(String),
    revision: expect.stringMatching(/^[0-9a-f]{64}$/),
  });
  await page.getByRole("button", { name: "Volver al editor" }).click();
  await page.getByRole("button", { name: "Propuestas", exact: true }).click();
  await page
    .getByRole("button", { name: /Comparar y gestionar escenarios/ })
    .click();
  const dialog = page.getByRole("dialog", { name: "Escenarios" });
  await dialog.getByLabel("Importar elección del cliente").setInputFiles({
    name: receipt.suggestedFilename(),
    mimeType: "application/json",
    buffer: bytes,
  });
  await expect(
    dialog.getByText("Elección registrada en el proyecto.", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("banner")).toContainText(
    /Guardado · \d+ elementos/,
    {
      timeout: 60000,
    },
  );
  await page.getByRole("button", { name: "Volver a tus proyectos" }).click();
  const projectCard = page
    .locator("button.project-card")
    .filter({ hasText: "Salón Serena" });
  await expect(projectCard.locator("img")).toHaveAttribute(
    "src",
    /^data:image\/png;base64,/,
  );
  await projectCard.click();
  await page.getByRole("button", { name: "Propuestas", exact: true }).click();
  await page
    .getByRole("button", { name: /Comparar y gestionar escenarios/ })
    .click();
  const [pdfFile] = await Promise.all([
    page.waitForEvent("download"),
    dialog
      .getByRole("button", { name: "Exportar presupuesto elegido" })
      .click(),
  ]);
  const pdfTask = getDocument({
    data: Uint8Array.from(await readFile((await pdfFile.path())!)),
  });
  try {
    const pdf = await pdfTask.promise;
    const { info } = await pdf.getMetadata();
    expect(info).toMatchObject({
      Author: "Estudio Serena",
      Subject: choice.revision,
    });
    const { items } = await (await pdf.getPage(1)).getTextContent();
    const content = items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    expect(content).toContain("Terciopelo verde");
    expect(content).toContain(choice.revision.slice(0, 12));
    expect(content).toMatch(/Total:\s*1\.?720,00\s*EUR/);
  } finally {
    await pdfTask.destroy();
  }
  const [csvFile] = await Promise.all([
    page.waitForEvent("download"),
    dialog
      .getByRole("button", { name: "Exportar cantidades elegidas (CSV)" })
      .click(),
  ]);
  const csv = await readFile((await csvFile.path())!, "utf8");
  const supply = csv.split(/\r?\n/).find((row) => row.includes('"DEMO-VERDE"'));
  expect(supply).toContain('"Terciopelo verde"');
  expect(supply).toContain('"Estudio Serena"');
  expect(supply).toContain(choice.revision);
  await dialog
    .getByRole("button", { name: "Aplicar propuesta elegida" })
    .click();
  await expect(dialog.getByText(/Aplicado: Terciopelo verde/)).toBeVisible();
});
