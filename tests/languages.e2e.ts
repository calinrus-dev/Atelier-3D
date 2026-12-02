import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
for (const language of ["en", "fr", "de", "it", "pt", "zh", "hi"]) {
  test(`interfaz ${language}: fuentes, ajustes y controles visibles`, async ({
    page,
    baseURL,
  }) => {
    const dict = JSON.parse(
      await readFile(`packages/i18n/${language}.json`, "utf8"),
    );
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.addInitScript(
      (language) => localStorage.setItem("atelier-language", language),
      language,
    );
    await page.goto(baseURL ?? "http://127.0.0.1:1420");
    await page
      .getByRole("button", { name: dict["Ahora no"], exact: true })
      .click();
    await page
      .getByRole("button", { name: dict["Configuración"], exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByLabel(dict["Tema"], { exact: true }),
    ).toBeVisible();
    await dialog.getByLabel(dict["Escala de interfaz"]).selectOption("125");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    expect(
      await page.locator("body").evaluate((el) => el.scrollWidth <= innerWidth),
    ).toBe(true);
    await page.screenshot({ path: `test-results/language-${language}.png` });
    await page.keyboard.press("Escape");
    await page
      .getByRole("button")
      .filter({
        has: page.getByRole("heading", {
          name: dict["Proyecto vacío"],
          exact: true,
        }),
      })
      .click();
    await page
      .getByRole("button", { name: dict["Cuaderno"], exact: true })
      .click();
    await dialog
      .getByRole("button", { name: dict["Nueva nota"], exact: true })
      .click();
    await expect(
      dialog.getByRole("button", { name: dict["Exportar Word"], exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("textbox", { name: dict["Título"], exact: true }),
    ).toHaveValue(dict["Nueva nota"]);
    expect(errors).toEqual([]);
  });
}
