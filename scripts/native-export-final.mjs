import { chromium, expect } from "@playwright/test";
import { cp, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
const browser = await chromium.connectOverCDP("http://127.0.0.1:9224");
const page = browser.contexts()[0].pages()[0];
page.setDefaultTimeout(30000);
const report = [];
try {
  if (!(await page.locator(".brand.compact").count()))
    await page
      .getByRole("button", { name: /Salón Serena · Demo verificada/ })
      .first()
      .click();
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await page.getByRole("button", { name: /Configurador web ↗/ }).click();
  await expect(page.frameLocator("iframe").locator("canvas")).toBeVisible();
  await page
    .frameLocator("iframe")
    .getByRole("button", { name: "Sillón Oliva", exact: true })
    .click();
  await expect(
    page
      .frameLocator("iframe")
      .getByRole("button", { name: "Sillón Oliva", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const text = await page
    .locator(".presentation-overlay header small")
    .innerText();
  const folder = text.split(" · servidor local")[0];
  const output = path.resolve("examples/publicacion-final");
  if (path.dirname(output) !== path.resolve("examples"))
    throw Error("Destino fuera de ejemplos");
  await rm(output, { recursive: true, force: true });
  await cp(folder, output, { recursive: true });
  const manifest = JSON.parse(
    await readFile(path.join(folder, "manifest.json"), "utf8"),
  );
  expect(manifest.scene.lighting).toEqual(
    JSON.parse(await readFile("examples/demo-project.json", "utf8")).lighting,
  );
  await page
    .getByRole("button", { name: "Volver al editor", exact: true })
    .click();
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await page.getByRole("button", { name: "Exportar PNG", exact: true }).click();
  await expect(
    page.getByText("PNG renderizado a la resolución de salida.", {
      exact: true,
    }),
  ).toBeVisible();
  await cp(
    await page.locator(".output-result p").innerText(),
    "examples/render-720p.png",
  );
  for (const res of ["1280x720", "1920x1080", "720x1280", "1080x1080"]) {
    await page.getByRole("dialog").locator("select").first().selectOption(res);
    await page
      .getByRole("button", { name: "Exportar MP4", exact: true })
      .click();
    await expect(
      page.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
    ).toBeVisible({ timeout: 240000 });
    const file = await page.locator(".output-result p").innerText();
    const verification = JSON.parse(
      await readFile(
        path.join(path.dirname(file), "verification.json"),
        "utf8",
      ),
    );
    await cp(
      file,
      "examples/recorrido-" + (res === "1280x720" ? "720p" : res) + ".mp4",
    );
    if (res === "1280x720")
      await writeFile(
        "examples/video-verification.json",
        JSON.stringify(verification, null, 2),
      );
    report.push({ resolution: res, file, verification });
    console.log("Validado", res);
  }
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await writeFile(
    "examples/video-profiles-qa.json",
    JSON.stringify(report, null, 2),
  );
} finally {
  await browser.close();
}
