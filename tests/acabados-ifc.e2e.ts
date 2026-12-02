import { expect, test } from "@playwright/test";

test("aplicar textura, cepillado y tejido a una pared IFC desde el inspector", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(baseURL ?? "http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page
    .locator("input[accept='.glb,.ifc'][hidden]")
    .setInputFiles("tests/fixtures/unit-wall.ifc");
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  const selectWall = async () => {
    const toggle = page.getByRole("button", {
      name: /^(Mostrar|Ocultar) contenido de Pared 2 x 3 m$/,
    });
    await expect(toggle).toBeVisible({ timeout: 60000 });
    if ((await toggle.getAttribute("aria-expanded")) === "false")
      await toggle.click();
    // The IFC product and its mesh share a name; only the leaf has a material slot.
    const surface = page
      .locator('[role="treeitem"]:not([aria-expanded])')
      .getByRole("button", { name: "Pared 2 x 3 m", exact: true });
    await surface.click();
    await expect(surface).toHaveAttribute("aria-pressed", "true");
  };
  await selectWall();

  await page.getByText("Texturas y acabado", { exact: true }).click();
  const texture = page.getByLabel("Textura Color · sRGB", { exact: true });
  await expect(texture).toBeEnabled();
  await texture.setInputFiles("public/materials/oak.png");
  await expect(page.getByText("oak.png", { exact: true })).toBeVisible();
  const supplySummary = page.getByText("Suministro de acabado", {
    exact: true,
  });
  const supply = supplySummary.locator("..");
  await supplySummary.click();
  await supply.getByLabel("Incluir suministro en el presupuesto").check();
  await supply.getByLabel("Referencia", { exact: true }).fill("IFC-PARED");
  await supply.getByRole("combobox", { name: /^Unidad/ }).selectOption("m²");
  const quantity = supply.getByLabel("Cantidad manual por instancia");
  await quantity.fill("3.5");
  await quantity.press("Enter");
  await supply.getByLabel("Asignar precio").check();
  const price = supply.getByLabel("Precio por unidad");
  await price.fill("12");
  await price.press("Enter");
  await page.getByText("Propiedades físicas", { exact: true }).click();
  await page.getByRole("button", { name: "Metal cepillado" }).click();
  const direction = page.getByLabel("Dirección del cepillado", { exact: true });
  await direction.fill("45");
  await direction.press("Enter");
  await expect(direction).toHaveValue("45");
  await page.getByRole("button", { name: "Tejido", exact: true }).click();
  await expect(
    page.getByLabel("Rugosidad del tejido", { exact: true }),
  ).toHaveValue("0.65");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible({ timeout: 60000 });
  await page.getByRole("button", { name: "Volver a tus proyectos" }).click();
  await page.locator("button.project-card").click();
  await selectWall();
  await page.getByText("Texturas y acabado", { exact: true }).click();
  await supplySummary.click();
  await expect(supply.getByLabel("Referencia", { exact: true })).toHaveValue(
    "IFC-PARED",
  );
  await expect(quantity).toHaveValue("3.5");
  await expect(price).toHaveValue("12");
  await expect(page.getByText("oak.png", { exact: true })).toBeVisible();
  await page.getByText("Propiedades físicas", { exact: true }).click();
  await expect(
    page.getByLabel("Rugosidad del tejido", { exact: true }),
  ).toHaveValue("0.65");
  await page.getByRole("button", { name: "Presentar", exact: true }).click();
  await expect(page.locator(".configurator canvas")).toBeVisible();
  expect(errors).toEqual([]);
});
