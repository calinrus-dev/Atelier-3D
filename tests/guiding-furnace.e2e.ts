import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
test("mantiene la energía en una superficie blanca con y sin guiado de caminos", async ({
  page,
}) => {
  test.setTimeout(360000);
  await page.goto(
    (process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420") + "/qa.html",
  );
  const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
  const results = [];
  const report = test.info().outputPath("furnace.json");
  for (const guiding of ["off", "radiance-cache"] as const) {
    const value = await page.evaluate(
      async ({ root, guiding }) => {
        const { renderFurnace }: typeof import("./guiding-furnace-browser") =
          await import(root + "tests/guiding-furnace-browser.ts");
        return renderFurnace(guiding);
      },
      { root, guiding },
    );
    results.push(value);
    await writeFile(report, JSON.stringify(results, null, 2));
  }
  for (const result of results) {
    expect(result.errors).toEqual([]);
    expect(result.samples).toBe(6);
    expect(result.mean).toBeGreaterThan(0.85);
    expect(result.mean).toBeLessThan(1.15);
    expect(result.maximum).toBeLessThan(8);
  }
  expect(Math.abs(results[0].mean - results[1].mean)).toBeLessThan(0.035);
  expect(results[0].stats.active).toBe(false);
  expect(results[1].stats.active).toBe(true);
  expect(results[1].stats.rays).toBeGreaterThan(1000);
  await test
    .info()
    .attach("furnace.json", { path: report, contentType: "application/json" });
});

test("captura y guarda una foto con cascadas desde el editor", async ({
  page,
}, info) => {
  test.setTimeout(300000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await page.getByRole("button", { name: /Foto HD/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Resolución", { exact: true })
    .selectOption("640x360");
  await dialog.getByLabel("Acumular durante").selectOption("5");
  await dialog.getByLabel("Muestreo de luz").selectOption("radiance-cache");
  await dialog.getByRole("button", { name: "Capturar foto HD" }).click();
  const save = dialog.getByRole("button", { name: "Guardar PNG" });
  await expect(save).toBeEnabled({ timeout: 240000 });
  const download = page.waitForEvent("download");
  await save.click();
  const output = info.outputPath("foto-cascadas.png");
  await (await download).saveAs(output);
  const png = await readFile(output);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(png.readUInt32BE(16)).toBe(640);
  expect(png.readUInt32BE(20)).toBe(360);
  expect(png.byteLength).toBeGreaterThan(2000);
  await expect(dialog.getByRole("status")).toContainText("Foto PNG guardada");
  const capture = info.outputPath("foto-cascadas-interfaz.png");
  await dialog.screenshot({ path: capture });
  await info.attach("Interfaz", { path: capture, contentType: "image/png" });
  expect(errors).toEqual([]);
});
