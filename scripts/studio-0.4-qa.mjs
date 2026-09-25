import { chromium, expect as baseExpect } from "@playwright/test";
import { writeFile, readFile, cp } from "node:fs/promises";
import path from "node:path";
const expect = baseExpect.configure({ timeout: 30000 });
const native = process.argv.includes("--native");
const browser = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9224")
  : await chromium.launch({ channel: "msedge", headless: true });
const page = native
  ? browser.contexts()[0].pages()[0]
  : await browser.newPage({ viewport: { width: 1440, height: 960 } });
page.setDefaultTimeout(30000);

const errors = [],
  report = { native, date: new Date().toISOString() };
page.on("pageerror", (e) => errors.push(e.message));
const read = () =>
  page.evaluate(async (native) => {
    if (native) {
      const recent = await window.__TAURI_INTERNALS__.invoke("recent_projects");
      return window.__TAURI_INTERNALS__.invoke("read_project", {
        id: recent[0].id,
      });
    }
    return JSON.parse(
      localStorage.getItem(
        "atelier-project-" +
          JSON.parse(localStorage.getItem("atelier-recents"))[0].id,
      ),
    );
  }, native);
const save = async () => {
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(400);
  return read();
};
const field = async (label, value) => {
  const input = page.getByRole("textbox", { name: label, exact: true });
  await input.fill(value);
  await input.press("Enter");
  await page.waitForTimeout(150);
};
try {
  if (!native) await page.goto("http://127.0.0.1:1420");
  if (await page.locator(".editor").count())
    await page.locator(".brand.compact").click();
  await page.getByRole("button", { name: "Plantillas", exact: true }).click();
  await page.locator(".template-card").first().click();
  await expect(
    page.locator(".tree-node").filter({ hasText: "Sofá de madera" }),
  ).toBeVisible();
  await page.locator(".project-title input").fill("QA Estudio 0.4");
  const base = await save();
  report.projectId = base.id;
  expect(base.nodes.filter((n) => n.catalogId)).toHaveLength(6);
  expect(await page.locator(".tree").innerText()).not.toMatch(
    /Pared|Suelo|Techo|Arquitectura/,
  );
  await page.locator(".tree-node").filter({ hasText: "Salón" }).dblclick();
  await field("Renombrar Salón", "Estancia principal");
  await expect(page.locator(".tree-rename")).toHaveCount(0);
  await page.locator(".room-dimensions summary").click();
  await field("Ancho interior", "620 cm");
  await field("Altura libre", "3 m");
  const resized = await save(),
    root = resized.nodes.find((n) => n.roomConfig);
  expect(root.roomConfig.width).toBe(6.2);
  expect(root.roomConfig.height).toBe(3);
  for (const n of base.nodes.filter((n) => n.catalogId))
    expect(resized.nodes.find((x) => x.id === n.id).matrix).toEqual(n.matrix);
  await page.locator(".room-dimensions summary").click();
  await page
    .locator(".surface-list button")
    .filter({ hasText: "Suelo" })
    .click();
  await page
    .getByLabel("Textura y relieve", { exact: true })
    .selectOption("terrazzo");
  await save();
  expect(
    (await read()).nodes.find((n) => n.surfaceRole === "floor").materials[0]
      .surface,
  ).toBe("terrazzo");
  await page.locator(".inspector-back").click();
  await page
    .getByRole("button", {
      name: "Añadir mueble a Estancia principal",
      exact: true,
    })
    .click();
  await expect(page.locator(".catalog-card")).toHaveCount(56);
  await page
    .getByRole("button", { name: "Colocar Mesa de centro", exact: true })
    .click();
  await expect(page.locator(".placement-bar")).toBeVisible();
  const placementBounds = await page.locator("canvas").boundingBox();
  await page.mouse.move(
    placementBounds.x + 10,
    placementBounds.y + placementBounds.height * 0.6,
  );
  await expect(page.locator(".gesture-hint")).toContainText(
    "Límite de la estancia",
  );
  await page.mouse.click(
    placementBounds.x + 10,
    placementBounds.y + placementBounds.height * 0.6,
  );
  await expect(page.locator(".placement-bar")).toBeVisible();
  report.invalidInsertionRejected = true;

  await page.keyboard.press("Escape");
  await expect(page.locator(".placement-bar")).toHaveCount(0);
  expect((await save()).nodes.length).toBe(resized.nodes.length);
  await page
    .getByRole("button", {
      name: "Añadir mueble a Estancia principal",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Colocar Mesa de centro", exact: true })
    .click();
  const canvas = page.locator("canvas"),
    box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.72);
  await page.keyboard.press("r");
  await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.72);
  await expect(page.locator(".placement-bar")).toHaveCount(0);
  await page.waitForTimeout(600);
  const placed = await save(),
    newFurniture = placed.nodes.find(
      (n) => n.catalogId && !resized.nodes.some((x) => x.id === n.id),
    );
  expect(newFurniture.parentId).toBe(root.id);
  expect(Math.abs(newFurniture.matrix[0])).toBeLessThan(1e-5);
  report.roomResizeAndPlacement = true;
  await page
    .locator(".tree-node")
    .filter({ hasText: "Mesa de centro" })
    .last()
    .click();
  await page.keyboard.press("F2");
  await field("Renombrar Mesa de centro", "Mesa auxiliar");
  await page
    .locator(".tree-node")
    .filter({ hasText: "Mesa auxiliar" })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Duplicar", exact: true }).click();
  await expect(
    page.locator(".tree-node").filter({ hasText: "Mesa auxiliar · copia" }),
  ).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(
    page.locator(".tree-node").filter({ hasText: "Mesa auxiliar · copia" }),
  ).toHaveCount(0);
  await page.locator(".tree-node").filter({ hasText: "Mesa auxiliar" }).click();
  await page.getByRole("button", { name: "Mueble", exact: true }).click();
  await page.waitForTimeout(400);
  await expect(
    page.getByRole("button", { name: "Mueble", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Escena", exact: true }).click();
  await page.getByRole("button", { name: "Recorrer", exact: true }).click();
  await page.waitForTimeout(500);
  await expect(page.locator(".walk-inspector")).toBeVisible();
  await page.locator(".scene-viewport").focus();
  const before = await save();
  await page.locator(".scene-viewport").focus();
  await page.keyboard.down("w");
  await page.waitForTimeout(500);
  await page.keyboard.up("w");
  const walked = await save();
  expect(
    Math.abs(walked.camera.position[2] - before.camera.position[2]),
  ).toBeGreaterThan(0.1);
  expect(walked.camera.position[1]).toBeCloseTo(1.65, 2);
  await page.getByRole("button", { name: "Gafas VR", exact: true }).click();
  await expect(page.locator(".viewport-message")).toContainText("WebXR");
  report.walkDistance = Math.abs(
    walked.camera.position[2] - before.camera.position[2],
  );
  report.vr =
    "Unsupported capability message verified; no physical headset test";
  await page
    .getByRole("button", { name: "Volver a editar", exact: true })
    .click();
  await page.getByRole("button", { name: "Estancias", exact: true }).click();
  await page.waitForTimeout(600);
  await save();
  await page.screenshot({
    path: `examples/studio-${native ? "native" : "web"}-light.png`,
  });
  await page
    .getByRole("button", { name: "Configuración", exact: true })
    .click();
  await page.getByLabel("Tema", { exact: true }).selectOption("dark");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.screenshot({
    path: `examples/studio-${native ? "native" : "web"}-dark.png`,
  });
  await page.locator(".brand.compact").click();
  await page.reload();
  await page
    .getByRole("button", { name: /QA Estudio 0.4/ })
    .first()
    .click();
  await expect(
    page.locator(".tree-node").filter({ hasText: "Mesa auxiliar" }),
  ).toBeVisible();
  report.saveReopen = true;
  if (native) {
    await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
    await page.getByRole("button", { name: /Configurador web ↗/ }).click();
    await expect(page.frameLocator("iframe").locator("canvas")).toBeVisible({
      timeout: 60000,
    });
    const folder = (
      await page.locator(".presentation-overlay header small").innerText()
    ).split(" · servidor local")[0];
    const credits = await readFile(path.join(folder, "CREDITOS.md"), "utf8");
    expect(credits).toContain("CC-BY-4.0");
    expect(credits).toContain("Calvente");
    await cp(folder, "examples/publicacion-studio", { recursive: true });
    report.publication = folder;
    await page
      .getByRole("button", { name: "Volver al editor", exact: true })
      .click();
    await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
    await page
      .getByRole("button", { name: "Exportar PNG", exact: true })
      .click();
    await expect(
      page.getByText("PNG renderizado a la resolución de salida.", {
        exact: true,
      }),
    ).toBeVisible();
    await cp(
      await page.locator(".output-result p").innerText(),
      "examples/studio-render.png",
    );
    await page
      .getByLabel("Contenido del vídeo", { exact: true })
      .selectOption("orbit");
    await page
      .getByRole("button", { name: "Exportar MP4", exact: true })
      .click();
    await expect(
      page.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
    ).toBeVisible({ timeout: 240000 });
    const video = await page.locator(".output-result p").innerText();
    await cp(video, "examples/studio-recorrido.mp4");
    const verification = JSON.parse(
      await readFile(
        path.join(path.dirname(video), "verification.json"),
        "utf8",
      ),
    );
    expect(verification.streams[0].codec_name).toBe("h264");
    expect(verification.streams[0].nb_read_frames).toBe("150");
    report.video = verification;
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  }
  expect(errors).toEqual([]);
  report.errors = errors;
  report.pass = true;
  console.log(JSON.stringify(report, null, 2));
} catch (e) {
  report.error = String(e);
  report.errors = errors;
  await page
    .screenshot({ path: "examples/studio-qa-failure.png" })
    .catch(() => {});
  throw e;
} finally {
  await writeFile(
    `examples/studio-${native ? "native" : "web"}-0.4-qa.json`,
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
