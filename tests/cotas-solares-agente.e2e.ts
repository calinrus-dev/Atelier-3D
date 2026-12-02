import { expect, test } from "@playwright/test";

test("una cota asociativa creada por el agente se edita en planta y 3D y conserva el estudio solar al reabrir", async ({
  page,
}, testInfo) => {
  const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
  await page.route(/\/src\/agent\/transport\.ts(?:\?.*)?$/, (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body:
        "export * from " +
        JSON.stringify(root + "tests/fixtures/measurement-model.ts") +
        ";",
    }),
  );
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page
    .getByRole("textbox", { name: "Nombre del proyecto" })
    .fill("Estudio solar Madrid");
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  await page
    .getByLabel("Mensaje para el agente")
    .fill(
      "Dibuja la sala y mide su ancho en planta. Estudia el sol de junio en Madrid.",
    );
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await page.getByRole("button", { name: "Aplicar cambios" }).click();
  await expect(
    page.getByText("He aplicado la cota y el estudio solar.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ocultar agente" }).click();
  await page.getByRole("tab", { name: "Vistas", exact: true }).click();
  await page
    .getByRole("button", { name: "Medir y seccionar…", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Medir y seccionar" });
  const row = dialog
    .locator(".measurement-row")
    .filter({ hasText: "Ancho de prueba" });
  await expect(row).toContainText(/300(?:[.,]0+)?\s*cm/);
  await row.getByRole("button", { name: "Editar Ancho de prueba" }).click();
  await dialog.getByLabel("Tipo de cota").selectOption("spatial");
  await dialog
    .locator("form")
    .getByRole("combobox", { name: /^Unidad\b/ })
    .selectOption("mm");
  await dialog.getByRole("button", { name: "Guardar cota" }).click();
  await expect(row).toContainText(/5[.\s]?000(?:[.,]0+)?\s*mm/);
  await page.screenshot({ path: testInfo.outputPath("cotas-solares.png") });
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
    .filter({ hasText: "Estudio solar Madrid" });
  await expect(projectCard.locator("img")).toHaveAttribute(
    "src",
    /^data:image\/png;base64,/,
  );
  await projectCard.click();
  await expect(
    page.getByRole("textbox", { name: "Nombre del proyecto" }),
  ).toHaveValue("Estudio solar Madrid");
  const saved = await page.evaluate(async (root) => {
    const { readProject }: typeof import("../apps/desktop/src/backend") =
      await import(root + "apps/desktop/src/backend.ts");
    const {
      resolveMeasurements,
    }: typeof import("../packages/document/dimensions") = await import(
      root + "packages/document/dimensions.ts"
    );
    const id = (
      await (
        window as unknown as {
          atelierAutomation: {
            snapshot(): Promise<{ project: { id: string } }>;
          };
        }
      ).atelierAutomation.snapshot()
    ).project.id;
    const doc = await readProject(id);
    return {
      room: doc.nodes.find((n) => n.roomConfig)?.id,
      measurement: resolveMeasurements(doc)[0],
      study: doc.lighting?.solarStudy,
      elevation: doc.lighting?.environment?.sunElevation,
    };
  }, root);
  expect(saved.measurement).toMatchObject({
    name: "Ancho de prueba",
    projection: "spatial",
    unit: "mm",
    length: 5,
    status: "ok",
    anchorA: { nodeId: saved.room },
    anchorB: { nodeId: saved.room },
  });
  expect(saved.study).toMatchObject({
    latitude: 40.4168,
    longitude: -3.7038,
    date: "2026-06-21",
    utcOffsetMinutes: 120,
    northDegrees: 15,
  });
  expect(saved.elevation).toBeGreaterThan(70);
  expect(saved.elevation).toBeLessThan(75);
});
