import { chromium, expect } from "@playwright/test";
const browser = await chromium.connectOverCDP("http://127.0.0.1:9224");
const page = browser.contexts()[0].pages()[0];
try {
  await expect(
    page.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
  ).toBeVisible();
  console.log("Interfaz confirma MP4 vertical terminado");
  await page
    .getByRole("dialog")
    .locator("select")
    .first()
    .selectOption("1080x1080");
  await page.getByRole("button", { name: "Exportar MP4", exact: true }).click();
  console.log("Iniciado 1080x1080");
} finally {
  await browser.close();
}
