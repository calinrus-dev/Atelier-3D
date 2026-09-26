import { test, expect } from "@playwright/test";

test("tutorial: crear, colocar, navegar, editar, guardar, presentar y exportar", async ({
  page: p,
}, testInfo) => {
  await p.setViewportSize({ width: 1200, height: 760 });
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const coach = p.getByRole("region", { name: "Tutorial guiado" });
  const next = async (title: string) => {
    await expect(coach.getByRole("status")).toHaveText("✓ Paso realizado", {
      timeout: 20000,
    });
    await coach.getByRole("button", { name: "Siguiente", exact: true }).click();
    await expect(coach.getByRole("heading", { name: title })).toBeVisible();
  };
  try {
    await p.goto("http://127.0.0.1:1420");
    await p
      .getByRole("button", { name: "Crear proyecto de práctica", exact: true })
      .click();
    await coach.waitFor();
    await expect(
      coach.getByRole("button", { name: "Siguiente", exact: true }),
    ).toBeDisabled();
    await coach
      .getByRole("button", { name: "Nueva estancia…", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Crear estancia", exact: true })
      .click();
    await next("Coloca un mueble");
    await coach
      .getByRole("button", { name: "Abrir catálogo", exact: true })
      .click();
    await p.getByLabel("Buscar muebles incluidos").fill("Mesa auxiliar");
    const names = await p
      .getByRole("button", { name: /^Colocar / })
      .allTextContents();
    console.log("MODELS", names);
    await p
      .getByRole("button", { name: /^Colocar / })
      .first()
      .click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    const canvas = p.locator("main.viewport canvas").first();
    await expect(canvas).toBeVisible();
    await p.waitForTimeout(600);
    const bb = (await canvas.boundingBox())!;
    await p.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * 0.66);
    await p.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.66);
    await next("Explora la escena");
    await p.mouse.move(bb.x + bb.width * 0.45, bb.y + bb.height * 0.3);
    await p.mouse.wheel(0, -120);
    await p.waitForTimeout(400);
    await next("Edita una pieza");
    await coach
      .getByRole("button", { name: "Seleccionar un mueble", exact: true })
      .click();
    await p
      .locator(".contextual-inspector")
      .getByLabel("Nombre", { exact: true })
      .fill("Mesa de práctica");
    await p
      .locator(".contextual-inspector")
      .getByLabel("Nombre", { exact: true })
      .press("Tab");
    await next("Guarda el proyecto");
    await coach
      .getByRole("button", { name: "Guardar proyecto", exact: true })
      .click();
    await next("Prueba la presentación");
    await coach.getByRole("button", { name: "Presentar", exact: true }).click();
    await p.locator(".presentation-overlay").waitFor();
    console.log(
      "PRESENT",
      await p.locator(".presentation-overlay header").innerText(),
    );
    await p
      .locator(".presentation-overlay")
      .getByRole("button", { name: /Volver/ })
      .click();
    await next("Exporta un resultado");
    await coach
      .getByRole("button", { name: "Abrir exportación", exact: true })
      .click();
    const d = await Promise.all([
      p.waitForEvent("download"),
      p.getByRole("button", { name: "Exportar PNG", exact: true }).click(),
    ]);
    await d[0].saveAs(testInfo.outputPath("tutorial-export.png"));
    await p
      .getByRole("dialog")
      .getByRole("button", { name: "Cerrar", exact: true })
      .click();
    await expect(coach.getByRole("status")).toHaveText("✓ Paso realizado");
    await coach.getByRole("button", { name: "Terminar", exact: true }).click();
    await expect(
      p.getByRole("heading", { name: "Práctica completada" }),
    ).toBeVisible();
    await p.screenshot({ path: testInfo.outputPath("tutorial-complete.png") });
    const progress = await p.evaluate(() =>
      JSON.parse(localStorage.getItem("atelier-tutorial-v1")!),
    );
    await p.getByRole("button", { name: "Continuar trabajando" }).click();
    await p.reload();
    await expect(
      p.getByRole("heading", { name: "Tus proyectos" }),
    ).toBeVisible();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    await p
      .getByRole("button", { name: "Primeros pasos", exact: true })
      .click();
    await expect(
      p.getByRole("heading", { name: "Primeros pasos" }),
    ).toBeVisible();
    await p.getByRole("button", { name: "Ahora no" }).click();
    const report = {
      ...progress,
      firstRun: true,
      actualRoom: true,
      actualFurniture: true,
      actualNavigation: true,
      actualEdit: true,
      actualSave: true,
      actualPresentation: true,
      actualPNG: true,
      noRestartOnReload: true,
      reopenHelp: true,
      errors,
    };
    await testInfo.attach("tutorial", {
      body: JSON.stringify(report, null, 2),
      contentType: "application/json",
    });
    expect(errors).toEqual([]);
    expect(progress.done).toHaveLength(7);
  } catch (e) {
    await p.screenshot({ path: testInfo.outputPath("tutorial-failed.png") });
    console.log(await p.locator("body").innerText());
    throw e;
  }
});
