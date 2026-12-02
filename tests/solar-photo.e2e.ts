import { expect, test } from "@playwright/test";
test("aplica y deshace el estudio solar desde el inspector", async ({
  page,
}) => {
  await page.goto(process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page.getByRole("tab", { name: "Estancia", exact: true }).click();
  await page
    .locator("summary")
    .filter({ hasText: /^Iluminación\s/ })
    .click();
  await page.getByText("Estudio solar", { exact: true }).click();
  await page.getByLabel("Latitud (°)", { exact: true }).fill("75");
  await page.getByLabel("Longitud este (°)").fill("0");
  await page.getByLabel("Fecha local").fill("2026-12-21");
  await page.getByLabel("Hora local").fill("12:00");
  await page.getByRole("button", { name: "Aplicar posición solar" }).click();
  await expect(page.getByText(/Sol bajo el horizonte/)).toBeVisible();
  await expect(page.getByLabel("Hora visual", { exact: true })).toBeDisabled();
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Hora visual", { exact: true })).toBeEnabled();
});
test("comparte la posición solar entre publicación y foto, y cambia la resolución sin reconstruir el BVH", async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.goto(
    (process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420") + "/qa.html",
  );
  const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
  const result = await page.evaluate(async (root) => {
    const { inspectSolarPhoto }: typeof import("./solar-photo-browser") =
      await import(root + "tests/solar-photo-browser.ts");
    return inspectSolarPhoto();
  }, root);
  expect(result.privateLocation).toBe(false);
  expect(result.publishedGround).toBe(true);
  expect(result.angle).toBeLessThan(1e-6);
  expect(result.darkerGroundPixels).toBeGreaterThan(20);
  expect(result.samplesBefore).toBeGreaterThanOrEqual(1);
  expect(result.resetSamples).toBe(0);
  expect(result.samplesAfter).toBeGreaterThanOrEqual(1);
  expect(result.preparations).toBe(1);
  expect(result.output).toEqual([192, 96]);
  expect(result.sameCanvas).toBe(true);
});
