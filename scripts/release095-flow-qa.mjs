import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const b = await chromium.launch({ channel: "msedge", headless: true }),
  p = await b.newPage({ viewport: { width: 1440, height: 960 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("http://127.0.0.1:1420");
  await p.getByRole("button", { name: "Plantillas", exact: true }).click();
  await p.locator(".template-card").first().click();
  await p.locator(".tree-add").first().waitFor();
  await expect(p.locator("canvas").first()).toBeVisible();
  await p.locator(".tree-add").first().click();
  await expect(
    p.getByRole("button", { name: "Mueble del catálogo…", exact: true }).last(),
  ).toBeVisible();
  await p
    .getByRole("button", { name: "Mueble del catálogo…", exact: true })
    .last()
    .click();
  await expect(
    p.getByRole("dialog", { name: "Catálogo de muebles" }),
  ).toBeVisible();
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+k");
  await p.getByRole("combobox", { name: "Buscar una acción" }).fill("medir");
  await p.keyboard.press("Enter");
  await expect(
    p.getByRole("dialog", { name: "Medir y seccionar" }),
  ).toBeVisible();
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+b");
  await expect(p.locator(".hierarchy")).toBeHidden();
  await p.keyboard.press("Control+b");
  await expect(p.locator(".hierarchy")).toBeVisible();
  const piece = p.locator('.tree-node[draggable="true"]').first();
  await piece.click();
  await p.getByText("Ficha y presupuesto", { exact: true }).click();
  const sku = p.getByLabel("SKU / Referencia", { exact: true });
  await sku.fill("QA-095");
  await sku.press("Tab");
  await expect(sku).toHaveValue("QA-095");
  await p
    .locator("canvas")
    .first()
    .click({ position: { x: 5, y: 5 } });
  await p.keyboard.press("Control+z");
  await piece.click();
  await expect(p.getByLabel("SKU / Referencia", { exact: true })).toHaveValue(
    "",
  );
  await p
    .getByRole("button", { name: "Añadir al proyecto", exact: true })
    .click();
  await p
    .getByRole("button", {
      name: "Crear espacios desde un plano…",
      exact: true,
    })
    .click();
  const data = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 500;
    const x = c.getContext("2d");
    x.fillStyle = "#eceee8";
    x.fillRect(0, 0, 800, 500);
    x.strokeStyle = "#34433c";
    x.lineWidth = 5;
    x.strokeRect(100, 100, 400, 300);
    return c.toDataURL().split(",")[1];
  });
  await p
    .locator(".plan-file input")
    .setInputFiles({
      name: "plano.png",
      mimeType: "image/png",
      buffer: Buffer.from(data, "base64"),
    });
  const canvas = p.locator(".plan-canvas");
  await canvas.waitFor();
  const box = await canvas.boundingBox();
  const point = (x, y) => ({
    x: box.x + (x / 800) * box.width,
    y: box.y + (y / 500) * box.height,
  });
  for (const [x, y] of [
    [100, 100],
    [500, 100],
  ]) {
    const v = point(x, y);
    await p.mouse.click(v.x, v.y);
  }
  const reference = p.getByLabel("Longitud de referencia", { exact: false });
  await reference.fill("4");
  await reference.press("Tab");
  await p.getByRole("button", { name: "2 · Dibujar espacios" }).click();
  let a = point(100, 100),
    z = point(500, 400);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  await p.mouse.move(z.x, z.y, { steps: 10 });
  await p.mouse.up();
  await expect(p.getByText("1 espacios ·", { exact: false })).toBeVisible();
  await p
    .getByRole("button", { name: "Crear desde el plano", exact: true })
    .click();
  await expect(p.locator(".tree-add")).toHaveCount(2);
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await p.screenshot({ path: "examples/release-0.9.5/editor-flujo.png" });
  await p.setViewportSize({ width: 1000, height: 680 });
  await p.getByRole("button", { name: "Configuración", exact: true }).click();
  await p.getByLabel("Tema", { exact: true }).selectOption("light");
  await p.keyboard.press("Escape");
  await p.screenshot({ path: "examples/release-0.9.5/editor-compacto.png" });
  expect(errors).toEqual([]);
  await mkdir("examples/release-0.9.5", { recursive: true });
  await writeFile(
    "examples/release-0.9.5/flow.json",
    JSON.stringify(
      {
        pass: true,
        version: "0.9.5",
        contextualAdd: true,
        palette: true,
        metadataUndo: true,
        calibratedPlan: true,
        errors,
      },
      null,
      2,
    ),
  );
  console.log("Flujo 0.9.5 verificado");
} catch (e) {
  await p.screenshot({ path: "examples/release-0.9.5/flow-error.png" });
  console.log((await p.locator("body").innerText()).slice(-6000));
  throw e;
} finally {
  await b.close();
}
