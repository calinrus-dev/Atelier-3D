import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

test("una cota asociativa sigue un mueble movido y se imprime con su nueva lectura", async ({
  page,
  baseURL,
}, testInfo) => {
  page.setDefaultTimeout(20000);
  const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
  await page.goto(baseURL ?? "http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  const ids = await page.evaluate(async (root) => {
    const {
      defaultRoom,
      newProject,
      identity,
    }: typeof import("../packages/document") = await import(
      root + "packages/document/index.ts"
    );
    const { roomNodes }: typeof import("../apps/desktop/src/templates") =
      await import(root + "apps/desktop/src/templates.ts");
    const { saveProject }: typeof import("../apps/desktop/src/backend") =
      await import(root + "apps/desktop/src/backend.ts");
    const doc = newProject("Cotas de aceptación"),
      part = await roomNodes({ ...defaultRoom, width: 9, depth: 6 });
    const room = part.nodes.find((n) => n.id === part.rootId)!;
    room.name = "Sala de estudio";
    const source = part.nodes.find((n) => n.surfaceRole === "north")!;
    const object = {
      ...source,
      id: crypto.randomUUID(),
      name: "Muestra CAD",
      surfaceRole: undefined,
      locked: false,
      catalogId: "muestra-cad",
      matrix: identity(),
    };
    object.matrix[12] = 3;
    object.matrix[13] = 0.5;
    doc.nodes = [...part.nodes, object];
    doc.resources = part.resources;
    await saveProject(doc);
    return { project: doc.id, room: room.id, object: object.id };
  }, root);
  await page.reload();
  await page
    .getByRole("button", { name: /Cotas de aceptación/ })
    .first()
    .click();
  const precision = async () => {
    await page.getByRole("tab", { name: "Vistas", exact: true }).click();
    await page
      .getByRole("button", { name: "Medir y seccionar…", exact: true })
      .click();
    return page.getByRole("dialog");
  };
  let modal = await precision();
  await modal.getByRole("button", { name: "Cota por coordenadas" }).click();
  await modal.getByLabel("Nombre de la cota").fill("Separación de muestra");
  await modal.getByLabel("Extremo A · Referencia").selectOption(ids.room);
  await modal.getByLabel("Extremo B · Referencia").selectOption(ids.object);
  await modal
    .getByRole("combobox", { name: "Unidad", exact: true })
    .selectOption("mm");
  await modal.getByRole("button", { name: "Guardar cota" }).click();
  await expect(
    modal.getByText("Separación de muestra · 3000 mm", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /Muestra CAD/ })
    .first()
    .click();
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Alt+ArrowRight");
  modal = await precision();
  const row = modal
    .locator(".measurement-row")
    .filter({ hasText: "Separación de muestra" });
  await expect(row).not.toContainText("3000 mm");
  const label = await row.locator("label").innerText();
  expect(label).toMatch(/Separación de muestra · \d+ mm/);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  const { bytes, published } = await page.evaluate(
    async ({ root, id }) => {
      const {
        readProject,
        readAsset,
      }: typeof import("../apps/desktop/src/backend") = await import(
        root + "apps/desktop/src/backend.ts"
      );
      const {
        technicalPDF,
      }: typeof import("../packages/export-core/technical-pdf") = await import(
        root + "packages/export-core/technical-pdf.ts"
      );
      const model = await readProject(id);
      const { AssetCache }: typeof import("../packages/scene-core") =
        await import(root + "packages/scene-core/index.ts");
      const { publication }: typeof import("../packages/export-core") =
        await import(root + "packages/export-core/index.ts");
      const {
        resolveMeasurements,
      }: typeof import("../packages/document/dimensions") = await import(
        root + "packages/document/dimensions.ts"
      );
      const cache = new AssetCache(readAsset);
      let published;
      try {
        const { manifest } = await publication(model, cache);
        const dimension = resolveMeasurements(manifest.scene)[0];
        published = dimension.name + " · " + dimension.label;
      } finally {
        await cache.dispose();
      }
      const font = await (await fetch("/fonts/NotoSans.ttf")).arrayBuffer();
      return {
        bytes: Array.from(
          await technicalPDF(model, { paper: "A4", scale: 50 }, font),
        ),
        published,
      };
    },
    { root, id: ids.project },
  );
  expect(published).toBe(label.trim());
  await writeFile(
    testInfo.outputPath("plano-cotado.pdf"),
    Uint8Array.from(bytes),
  );
  const task = getDocument({ data: Uint8Array.from(bytes) });
  try {
    const pdf = await task.promise;
    const content = await (await pdf.getPage(1)).getTextContent();
    expect(
      content.items.map((v) => ("str" in v ? v.str : "")).join(" "),
    ).toContain(label.trim());
  } finally {
    await task.destroy();
  }
  await page.getByRole("tab", { name: "Vistas", exact: true }).click();
  await page
    .getByRole("button", { name: "Vista superior", exact: true })
    .click();
  modal = await precision();
  await modal
    .getByRole("button", { name: "Medir dos puntos", exact: true })
    .click();
  const canvas = page.locator(".scene-viewport canvas").first();
  const box = await canvas.boundingBox();
  if (!box) throw Error("Falta el lienzo de la planta");
  await canvas.click({
    position: { x: box.width * 0.47, y: box.height * 0.53 },
  });
  await canvas.click({
    position: { x: box.width * 0.55, y: box.height * 0.56 },
  });
  await expect(
    page.getByText("Cota guardada. Marca otra pareja de puntos o pulsa Esc.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        async ({ root, id }) => {
          const { readProject }: typeof import("../apps/desktop/src/backend") =
            await import(root + "apps/desktop/src/backend.ts");
          const last = (await readProject(id)).measurements?.at(-1);
          return {
            picked: last?.name === "Medida 2",
            projected: last?.projection,
            attached: !!(last?.anchorA?.nodeId && last.anchorB?.nodeId),
          };
        },
        { root, id: ids.project },
      ),
    )
    .toEqual({ picked: true, projected: "plan", attached: true });
});
