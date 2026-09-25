import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const b = await chromium.connectOverCDP("http://127.0.0.1:9224");
const p = b.contexts()[0].pages()[0];
const report = { version: "0.3.0", date: new Date().toISOString() };
try {
  await p.getByRole("button", { name: "Vista", exact: true }).click();
  const limits = p.getByRole("checkbox", {
    name: "Respetar límites y evitar solapamientos",
    exact: true,
  });
  await expect(limits).toBeChecked();
  await limits.uncheck();
  await expect(limits).not.toBeChecked();
  await limits.check();
  await p.keyboard.press("Escape");
  report.limitsMenu = true;
  await p.locator(".brand.compact").click();
  await p
    .getByRole("button", { name: /Estudio · Ejemplo 0.3/ })
    .first()
    .click();
  await expect(p.locator(".scene-viewport canvas")).toBeVisible();
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await p.screenshot({ path: "examples/native-studio-final-0.3.png" });
  report.pass = true;
} finally {
  await writeFile(
    "examples/native-final-0.3-qa.json",
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
