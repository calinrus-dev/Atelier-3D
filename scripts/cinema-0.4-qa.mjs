import { chromium, expect as baseExpect } from "@playwright/test";
import { writeFile, cp, readFile } from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
const native = process.argv.includes("--native"),
  expect = baseExpect.configure({ timeout: 30000 });
const b = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9224")
  : await chromium.launch({ channel: "msedge", headless: true });
const p = native
  ? b.contexts()[0].pages()[0]
  : await b.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [],
  report = { version: "0.4.0", native, date: new Date().toISOString() };
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(30000);
const field = async (label, value) => {
  const e = p.getByRole("textbox", { name: label, exact: true });
  await e.fill(value);
  await e.press("Enter");
};
try {
  if (!native) await p.goto("http://127.0.0.1:1420");
  if (await p.locator(".editor").count())
    await p.locator(".brand.compact").click();
  await p.getByRole("button", { name: "Plantillas", exact: true }).click();
  await p.locator(".template-card").first().click();
  await expect(
    p.locator(".tree-node").filter({ hasText: "Sofá de madera" }),
  ).toBeVisible();
  await p
    .locator(".project-title input")
    .fill("Estudio de vídeo · Ejemplo 0.4");
  await p.getByRole("tab", { name: "Vistas", exact: true }).click();
  await p
    .getByRole("button", { name: "Comparar modelos", exact: true })
    .click();
  const options = await p
    .getByLabel("Modelo 1 de comparación")
    .locator("option")
    .evaluateAll((os) => os.map((o) => ({ id: o.value, name: o.textContent })));
  await p
    .getByLabel("Modelo 1 de comparación")
    .selectOption(options.find((o) => o.name.includes("Sofá de madera")).id);
  await p
    .getByLabel("Modelo 2 de comparación")
    .selectOption(
      options.find(
        (o) =>
          o.id !== options.find((v) => v.name.includes("Sofá de madera")).id &&
          o.name !== "Salón",
      ).id,
    );
  await expect(p.locator(".comparison-pane canvas")).toHaveCount(2);
  await p.waitForTimeout(1200);
  await p.screenshot({
    path: `examples/comparison-${native ? "native" : "web"}.png`,
  });
  for (const pane of await p.locator(".comparison-pane").all())
    expect(await pane.locator("canvas").boundingBox()).toMatchObject({
      height: expect.any(Number),
    });
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.getByRole("tab", { name: "Estancia", exact: true }).click();
  await p
    .getByRole("button", { name: "+ Nueva estancia", exact: true })
    .first()
    .click();
  await p.getByRole("button", { name: "Crear estancia", exact: true }).click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await p.getByRole("tab", { name: "Vídeo", exact: true }).click();
  await p
    .getByRole("button", { name: "Secuencia de vídeo…", exact: true })
    .click();
  await expect(
    p.getByLabel("Nombre del plano 1", { exact: true }),
  ).toBeVisible();
  await p.locator(".film-recipes summary").click();
  const roomLabels = await p.locator(".film-rooms label").allTextContents();
  expect(roomLabels).toHaveLength(2);
  await p.locator(".film-rooms input").last().uncheck();
  await p.getByRole("button", { name: /Visita breve/ }).click();
  await expect(p.locator(".shot-list>li")).toHaveCount(2);
  await p.locator(".film-rooms input").last().check();
  await p.locator(".film-rooms button").last().isDisabled();
  await p.locator(".film-rooms button").nth(2).click();
  await p.getByRole("button", { name: /Galería pausada/ }).click();
  await expect(p.locator(".shot-list>li")).toHaveCount(4);
  // Remove the default shot, disable one remaining shot and reorder the others.
  await p.getByLabel("Eliminar plano 1", { exact: true }).click();
  await p.getByLabel("Incluir plano 3", { exact: true }).uncheck();
  await field("Nombre del plano 1", "Salón · Entrada");
  await field("Duración del plano 1", "2");
  await field("Duración del plano 2", "2");
  await p
    .getByLabel("Cámara del plano 2", { exact: true })
    .selectOption("orbit-right");
  await p
    .getByLabel("Transición del plano 2", { exact: true })
    .selectOption("dissolve");
  await p.getByLabel("Subir plano 2", { exact: true }).click();
  await p
    .getByLabel("Transición del plano 2", { exact: true })
    .selectOption("dissolve");
  await expect(
    p.getByRole("button", { name: "Reproducir secuencia", exact: true }),
  ).toBeEnabled();
  await p
    .getByRole("button", { name: "Reproducir secuencia", exact: true })
    .click();
  await expect
    .poll(() =>
      p.getByLabel("Tiempo de secuencia", { exact: true }).inputValue(),
    )
    .not.toBe("0");
  await p
    .getByRole("button", { name: "Pausar secuencia", exact: true })
    .click();
  await p.getByLabel("Tiempo de secuencia", { exact: true }).fill("2.3");
  await p.waitForTimeout(200);
  await p.screenshot({
    path: `examples/cinema-${native ? "native" : "web"}.png`,
  });
  report.preview = true;
  report.comparison = true;
  report.roomSelectionAndOrder = true;
  await p
    .getByRole("button", { name: "Exportar secuencia…", exact: true })
    .click();
  await expect(
    p.getByLabel("Contenido del vídeo", { exact: true }),
  ).toHaveValue("sequence");
  if (native) {
    await p.getByLabel("Calidad MP4", { exact: true }).selectOption("draft");
    await p.getByRole("button", { name: "Exportar MP4", exact: true }).click();
    await expect(
      p.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
    ).toBeVisible({ timeout: 240000 });
    const video = await p.locator(".output-result p").innerText();
    await cp(video, "examples/secuencia-estancias.mp4");
    report.video = JSON.parse(
      await readFile(
        path.join(path.dirname(video), "verification.json"),
        "utf8",
      ),
    );
    expect(report.video.streams[0].nb_read_frames).toBe("120");
    expect(report.video.streams[0].duration).toBe("4.000000");
    execFileSync("ffmpeg", ["-v", "error", "-i", video, "-f", "null", "-"], {
      stdio: "pipe",
    });
    report.decoded = true;
    await p
      .getByRole("button", { name: "Historial de exportaciones…", exact: true })
      .click();
    await p.getByRole("button", { name: "Ver", exact: true }).first().click();
    await expect(p.locator("video")).toBeVisible();
    await p.locator("video").evaluate((v) => v.play());
    await expect
      .poll(() => p.locator("video").evaluate((v) => v.currentTime))
      .toBeGreaterThan(1);
    await p.locator("video").evaluate((v) => {
      v.currentTime = 3;
    });
    await expect
      .poll(() => p.locator("video").evaluate((v) => v.currentTime))
      .toBeGreaterThanOrEqual(3);
    report.historyVideoPlayback = true;
  }
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  const doc = await p.evaluate(async (native) => {
    if (native) {
      const list = await window.__TAURI_INTERNALS__.invoke("recent_projects");
      return window.__TAURI_INTERNALS__.invoke("read_project", {
        id: list[0].id,
      });
    }
    const list = JSON.parse(localStorage.getItem("atelier-recents"));
    return JSON.parse(localStorage.getItem("atelier-project-" + list[0].id));
  }, native);
  expect(doc.film.shots).toHaveLength(3);
  expect(doc.film.shots.filter((s) => s.enabled)).toHaveLength(2);
  expect(
    new Set(doc.film.shots.filter((s) => s.enabled).map((s) => s.targetId))
      .size,
  ).toBe(2);
  report.projectId = doc.id;
  report.shots = doc.film.shots;
  await p.locator(".brand.compact").click();
  await p
    .getByRole("button", { name: /Estudio de vídeo · Ejemplo 0.4/ })
    .first()
    .click();
  await p.getByRole("tab", { name: "Vídeo", exact: true }).click();
  await p
    .getByRole("button", { name: "Secuencia de vídeo…", exact: true })
    .click();
  await expect(p.locator(".shot-list>li")).toHaveCount(3);
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.getByRole("tab", { name: "Edición", exact: true }).click();
  await p.getByRole("button", { name: /^Catálogo/ }).click();
  await expect(p.locator(".catalog-card img").first()).toBeVisible();
  await p.waitForTimeout(500);
  await p.screenshot({
    path: `examples/catalog-${native ? "native" : "web"}-contrast.png`,
  });
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  report.errors = errors;
  expect(errors).toEqual([]);
  report.pass = true;
  console.log(JSON.stringify(report, null, 2));
} catch (e) {
  report.error = String(e);
  await p.screenshot({ path: "examples/cinema-failure.png" });
  throw e;
} finally {
  await writeFile(
    `examples/cinema-${native ? "native" : "web"}-0.4-qa.json`,
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
