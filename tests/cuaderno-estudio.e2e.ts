import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type {
  Message,
  ToolDefinition,
} from "../apps/desktop/src/agent/transport";

const sceneTimeout = 60_000;
test.use({
  viewport: { width: 1100, height: 740 },
  actionTimeout: sceneTimeout,
});

test("el cuaderno se comparte durante un envío, guarda la memoria aprobada y no aparece en la publicación", async ({
  page,
}, testInfo) => {
  const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
  await page.route(/\/src\/agent\/transport\.ts(?:\?.*)?$/, (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body:
        "export * from " +
        JSON.stringify(root + "tests/fixtures/notebook-model.ts") +
        ";",
    }),
  );
  type Request = { messages: Message[]; tools: ToolDefinition[] };
  const requests: Request[] = [];
  await page.exposeFunction("recordNotebookRequest", (req: Request) => {
    requests.push(req);
  });
  await page.addInitScript(() =>
    window.addEventListener("qa-notebook-send", (event) => {
      (
        window as unknown as { recordNotebookRequest(req: Request): void }
      ).recordNotebookRequest((event as CustomEvent<Request>).detail);
    }),
  );
  await page.goto(process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: "Plantillas", exact: true }).click();
  await page.getByRole("button", { name: /Salón Serena/ }).click();
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  await expect(
    page.locator("main.viewport canvas[data-scene-builds]"),
  ).toBeVisible({ timeout: sceneTimeout });
  const open = page.getByRole("button", { name: "Cuaderno", exact: true });
  await open.click();
  const notebook = page.getByRole("dialog", { name: "Cuaderno" });
  await notebook
    .getByRole("button", { name: "Nueva nota", exact: true })
    .click();
  const noteTitle = "Acuerdo privado de materiales";
  await notebook.getByLabel("Título", { exact: true }).fill(noteTitle);
  await notebook
    .getByRole("textbox", { name: "Texto", exact: true })
    .fill(
      "Se reserva la muestra MARFIL-27 para la revisión textil del salón. Acabados: cañamazo & roble <serie α>.",
    );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  const grant = page.getByRole("checkbox", {
    name: "Compartir textos del cuaderno en este envío",
  });
  const budget = page.getByRole("checkbox", {
    name: "Compartir presupuesto en este envío",
  });
  async function send(prompt: string) {
    await page.getByLabel("Mensaje para el agente").fill(prompt);
    await page.getByRole("button", { name: "Enviar mensaje" }).click();
  }
  await send("Consulta el índice sin compartir.");
  await expect(
    page.getByText("No se ha compartido el cuaderno.", { exact: true }),
  ).toBeVisible();
  for (const request of requests) {
    expect(request.tools.map((t) => t.function.name)).not.toContain(
      "list_documents",
    );
    expect(JSON.stringify(request.messages)).not.toMatch(
      /MARFIL-27|Acuerdo privado de materiales/,
    );
  }
  await page.getByText("Herramientas MCP", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Muestras de prueba" }).check();
  await budget.check();
  await grant.check();
  await expect(budget).not.toBeChecked();
  const start = requests.length;
  const prompt = "Prepara la memoria de acabados del salón.";
  await send(prompt);
  const apply = page.getByRole("button", { name: "Aplicar cambios" });
  await expect(apply).toBeVisible();
  await page.getByRole("button", { name: "Descartar", exact: true }).click();
  await expect(
    page
      .locator(".agent-entry.assistant")
      .filter({ hasText: "Cambios descartados." }),
  ).toBeVisible();
  await open.click();
  await expect(
    notebook.getByRole("button", { name: "Memoria de acabados", exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await grant.check();
  await send(prompt);
  await apply.click();
  await expect(
    page
      .locator(".agent-entry.assistant")
      .filter({ hasText: "La memoria está disponible para su revisión." }),
  ).toBeVisible();
  for (const req of requests.slice(start)) {
    const names = req.tools.map((t) => t.function.name);
    expect(names).toEqual(
      expect.arrayContaining(["list_documents", "read_document", "edit_scene"]),
    );
    expect(
      names.some((n) => n.startsWith("mcp_") || n === "get_budget_summary"),
    ).toBe(false);
  }
  await expect(grant).not.toBeChecked();
  const privateEnd = requests.length;
  await send("Continúa con la distribución.");
  await expect(
    page.getByText("Podemos seguir con la distribución.", { exact: true }),
  ).toBeVisible();
  expect(
    JSON.stringify(requests.slice(privateEnd).map((r) => r.messages)),
  ).not.toMatch(
    /MARFIL-27|Prepara la memoria|Acuerdo privado de materiales|La memoria está disponible/,
  );
  await page.getByRole("button", { name: "Ocultar agente" }).click();
  const save = page.getByRole("button", { name: "Guardar", exact: true });
  await save.click();
  // The write also renders a thumbnail and refreshes the project list before
  // returning control. Reopening below verifies the persisted notebook contents.
  await expect(save).toBeEnabled({ timeout: 60000 });
  await expect(
    page.getByRole("banner").getByText(/^Guardado · \d+ elementos$/),
  ).toBeVisible();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Volver a tus proyectos" }).click();
  await page
    .locator("button.project-card")
    .filter({ hasText: "Salón Serena" })
    .click();
  await open.click();
  await notebook
    .getByRole("button", { name: "Memoria de acabados", exact: true })
    .click();
  await expect(
    notebook.getByRole("textbox", { name: "Texto", exact: true }),
  ).toHaveValue(/MARFIL-27/);
  await notebook
    .getByText("Presentación del documento", { exact: true })
    .click();
  await expect(notebook.getByLabel("Estudio", { exact: true })).toHaveValue(
    "Estudio Serena",
  );
  await expect(
    notebook.getByLabel("Destinatario", { exact: true }),
  ).toHaveValue("Propiedad del salón");
  await page.screenshot({ path: testInfo.outputPath("cuaderno-serena.png") });
  const [pdf] = await Promise.all([
    page.waitForEvent("download"),
    notebook.getByRole("button", { name: "Exportar PDF", exact: true }).click(),
  ]);
  const pdfPath = testInfo.outputPath("memoria-serena.pdf");
  await pdf.saveAs(pdfPath);
  const task = getDocument({
    data: new Uint8Array(await readFile(pdfPath)),
    useSystemFonts: true,
  });
  try {
    const doc = await task.promise;
    expect(doc.numPages).toBe(1);
    const content = await (await doc.getPage(1)).getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    for (const term of [
      "Memoria de acabados",
      "Estudio Serena",
      "Propiedad del salón",
      "MARFIL-27",
      "1 / 1",
    ])
      expect(text).toContain(term);
  } finally {
    await task.destroy();
  }
  await notebook.getByLabel("Papel").selectOption("Letter");
  const [word] = await Promise.all([
    page.waitForEvent("download"),
    notebook
      .getByRole("button", { name: "Exportar Word", exact: true })
      .click(),
  ]);
  const wordPath = testInfo.outputPath("memoria-serena.docx");
  await word.saveAs(wordPath);
  const zipped = unzipSync(new Uint8Array(await readFile(wordPath)));
  expect(Object.keys(zipped)).toEqual(
    expect.arrayContaining([
      "[Content_Types].xml",
      "_rels/.rels",
      "word/document.xml",
      "word/_rels/document.xml.rels",
      "word/footer1.xml",
    ]),
  );
  const ooxml = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const list = (name: string) =>
      Array.from(doc.getElementsByTagNameNS(ns, name));
    const pg = list("pgSz")[0];
    return {
      errors: doc.getElementsByTagName("parsererror").length,
      text: list("t")
        .map((n) => n.textContent)
        .join("\n"),
      colors: list("color").map((n) =>
        n.getAttributeNS(ns, "val")?.toLowerCase(),
      ),
      page: [pg.getAttributeNS(ns, "w"), pg.getAttributeNS(ns, "h")],
    };
  }, strFromU8(zipped["word/document.xml"]));
  expect(ooxml.errors).toBe(0);
  for (const term of [
    "Memoria de acabados",
    "Estudio Serena",
    "Propiedad del salón",
    "MARFIL-27",
    "cañamazo & roble <serie α>",
  ])
    expect(ooxml.text).toContain(term);
  expect(ooxml.colors).toContain("496550");
  expect(ooxml.page).toEqual(["12240", "15840"]);
  const longBody =
    Array.from(
      { length: 84 },
      (_, i) =>
        "Estancia " +
        (i + 1) +
        " · Comprobar la muestra y registrar la aprobación del acabado.",
    ).join("\n") + "\nFIN DE LA MEDICIÓN";
  await notebook
    .getByRole("textbox", { name: "Texto", exact: true })
    .fill(longBody);
  const [appendix] = await Promise.all([
    page.waitForEvent("download"),
    notebook.getByRole("button", { name: "Exportar PDF", exact: true }).click(),
  ]);
  const longPdf = getDocument({
    data: new Uint8Array(await readFile((await appendix.path())!)),
    useSystemFonts: true,
  });
  try {
    const doc = await longPdf.promise;
    expect(doc.numPages).toBeGreaterThan(1);
    for (let i = 1; i <= doc.numPages; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");
      expect(text).toContain(i + " / " + doc.numPages);
      if (i === doc.numPages) expect(text).toContain("FIN DE LA MEDICIÓN");
    }
  } finally {
    await longPdf.destroy();
  }
  await page.keyboard.press("Escape");
  const exported = await page.evaluate(async (root) => {
    const { AssetCache }: typeof import("../packages/scene-core") =
      await import(root + "packages/scene-core/index.ts");
    const { publication }: typeof import("../packages/export-core") =
      await import(root + "packages/export-core/index.ts");
    const {
      readAsset,
      readProject,
    }: typeof import("../apps/desktop/src/backend") = await import(
      root + "apps/desktop/src/backend.ts"
    );
    const id = (
      await (
        window as unknown as {
          atelierAutomation: {
            snapshot(): Promise<{ project: { id: string } }>;
          };
        }
      ).atelierAutomation.snapshot()
    ).project.id;
    const saved = await readProject(id),
      cache = new AssetCache(readAsset);
    try {
      const { manifest, bytes } = await publication(saved, cache);
      const view = new DataView(bytes);
      if (view.getUint32(16, true) !== 0x4e4f534a)
        throw Error("Falta el bloque JSON del GLB");
      const glb = new TextDecoder().decode(
        new Uint8Array(bytes, 20, view.getUint32(12, true)),
      );
      const privateText =
        /MARFIL-27|Acuerdo privado de materiales|Memoria de acabados/;
      return {
        local: saved.notebook?.length,
        manifest: privateText.test(JSON.stringify(manifest)),
        glb: privateText.test(glb),
      };
    } finally {
      await cache.dispose();
    }
  }, root);
  expect(exported).toEqual({ local: 2, manifest: false, glb: false });
});
