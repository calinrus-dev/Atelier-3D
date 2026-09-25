import { chromium, expect } from "@playwright/test";
import { writeFile, mkdir } from "node:fs/promises";
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.ATELIER_CDP_PORT??9224}`);
const page = browser.contexts()[0].pages()[0];
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await mkdir("examples", { recursive: true });
try {
  if (await page.locator(".brand.compact").count())
    await page.locator(".brand.compact").click();
  await page
    .getByRole("button", { name: /Salón Serena/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  await page.getByLabel('Nombre del proyecto',{exact:true}).fill('Salón Serena · Primera entrega');
  await page
    .locator(".tree-node")
    .filter({ hasText: /Sofá[ _]Lino/ })
    .first()
    .click();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(
    /Sofá[ _]Lino/,
  );
  const x = page.getByRole("textbox", { name: "Posición X", exact: true });
  await x.fill("0,5");
  await x.press("Enter");
  await page
    .getByRole("button", { name: "Guardar recurso", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Guardar revisión", exact: true })
    .click();
  await expect(page.locator(".asset-card").first()).toBeVisible();
  await page
    .locator(".tree-node")
    .filter({ hasText: "Fabric_Base" })
    .first()
    .click();
  await page
    .getByRole("button", { name: "+ Opción para el cliente", exact: true })
    .click();
  await page.getByLabel("Etiqueta", { exact: true }).fill("Tapizado del sofá");
  await page.getByRole("button", { name: "Crear opción", exact: true }).click();
  await page
    .getByRole("button", { name: "Guardar propuesta", exact: true })
    .click();
  await page.locator(".option-row select").first().selectOption("v1");
  await page
    .getByRole("button", { name: "Guardar propuesta", exact: true })
    .click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "examples/native-editor-claro.png" });
  await page.getByLabel("Tema", { exact: true }).selectOption("dark");
  await page.getByLabel('Elegir color de acento',{exact:true}).click();
  await page.getByRole('button',{name:'Acento Azul',exact:true}).click();
  await page.getByLabel('Elegir color de acento',{exact:true}).click();
  await page.screenshot({ path: "examples/native-editor-oscuro.png" });
  await page.getByLabel("Tema", { exact: true }).selectOption("light");
  await page.getByRole("button", { name: "Presentar", exact: true }).click();
  await page.getByRole("button", { name: "Oliva", exact: true }).click();
  await page.screenshot({ path: "examples/native-presentacion.png" });
  await page
    .getByRole("button", { name: "Volver al editor", exact: true })
    .click();
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await page.getByRole("button", { name: /Configurador web ↗/ }).click();
  await expect(page.frameLocator("iframe").locator("canvas")).toBeVisible();
  await page
    .frameLocator("iframe")
    .getByRole("button", { name: "Arcilla", exact: true })
    .click();
  await page.screenshot({ path: "examples/native-publicacion.png" });
  console.log("PUBLICATION", await page.locator("iframe").getAttribute("src"));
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
  console.log("PNG", await page.locator(".output-result").innerText());
  await page.getByRole("button", { name: "Exportar MP4", exact: true }).click();
  await expect(
    page.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
  ).toBeVisible({ timeout: 240000 });
  console.log("MP4", await page.locator(".output-result").innerText());
  await page.screenshot({ path: "examples/native-video-completado.png" });
  await writeFile(
    "examples/native-smoke.json",
    JSON.stringify(
      { passed: true, errors, date: new Date().toISOString(), url: page.url() },
      null,
      2,
    ),
  );
  if (errors.length) throw Error(errors.join("\n"));
} catch (e) {
  await page.screenshot({ path: "examples/native-failure.png" });
  await writeFile(
    "examples/native-failure.txt",
    (await page.locator("body").innerText()) + "\n" + String(e),
  );
  throw e;
} finally {
  await browser.close();
}
