import { expect, test } from "@playwright/test";

test("Foto HD conserva el muestreo al cerrar el diálogo y al volver a abrir el proyecto", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page
    .getByRole("textbox", { name: "Nombre del proyecto" })
    .fill("Estudio del ventanal");
  await page
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  const photo = page.getByRole("dialog", { name: "Foto HD", exact: true });
  const sampling = photo.getByRole("combobox", { name: "Muestreo de luz" });
  const openPhoto = async () => {
    await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
    await page.getByRole("button", { name: /Foto HD/ }).click();
  };
  await openPhoto();
  await expect(sampling).toHaveValue("off");
  await sampling.selectOption("radiance-cache");
  await page.keyboard.press("Escape");
  await expect(photo).toBeHidden();
  await openPhoto();
  await expect(sampling).toHaveValue("radiance-cache");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Volver a tus proyectos" }).click();
  await page
    .locator("button.project-card")
    .filter({ hasText: "Estudio del ventanal" })
    .click();
  await openPhoto();
  await expect(sampling).toHaveValue("radiance-cache");
  await sampling.selectOption("off");
  await page.keyboard.press("Escape");
  await openPhoto();
  await expect(sampling).toHaveValue("off");
});
