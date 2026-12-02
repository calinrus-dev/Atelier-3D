import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
test("recorrido web del editor con archivos GLB reales", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(baseURL ?? "http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("heading", { name: "Tus proyectos" }).waitFor();
  await page.getByRole("button", { name: "Plantillas", exact: true }).click();
  await page.getByRole("button", { name: /Salón Serena/ }).click();
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  await page
    .getByRole("button", { name: "Sofá Lino", exact: false })
    .first()
    .waitFor();
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  // Saving the project also renders its thumbnail, including on a software GPU.
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible({ timeout: 60_000 });
  await mkdir("test-results", { recursive: true });
  await page.screenshot({ path: "test-results/editor-claro.png" });
  await page
    .getByRole("button", { name: "Configuración", exact: true })
    .click();
  await page.getByLabel("Tema", { exact: true }).selectOption("dark");
  await page.keyboard.press("Escape");
  await page.screenshot({
    path: "test-results/editor-oscuro.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Presentar", exact: true }).click();
  await page.getByRole("button", { name: "Volver al editor" }).waitFor();
  await expect(page.locator(".configurator canvas")).toBeVisible();
  expect(errors).toEqual([]);
});
