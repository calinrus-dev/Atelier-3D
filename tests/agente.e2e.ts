import { expect, test, type Page } from "@playwright/test";

const sceneTimeout = 60_000;
test.use({
  viewport: { width: 1100, height: 740 },
  actionTimeout: sceneTimeout,
});

type Snapshot = {
  project: {
    nodes: { name: string }[];
    views: { name: string; camera: { fov: number } }[];
  };
  diagnostic: { undoDepth: number };
};
function snapshot(page: Page) {
  return page.evaluate(() =>
    (
      window as unknown as {
        atelierAutomation: { snapshot(): Promise<Snapshot> };
      }
    ).atelierAutomation.snapshot(),
  );
}
const fixture =
  "/@fs/" +
  process.cwd().replaceAll("\\", "/") +
  "/tests/fixtures/agent-transport.ts";
test.beforeEach(async ({ page }) => {
  await page.route(/\/src\/agent\/transport\.ts(?:\?.*)?$/, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: "export * from " + JSON.stringify(fixture) + ";",
    }),
  );
  await page.goto(process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
});
async function openEmptyProjectAndAgent(page: Page) {
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await openAgent(page);
}
async function openAgent(page: Page) {
  // The viewport marks its canvas when buildScene finishes and the editor owns
  // the result. The toolbar mounts earlier, during renderer initialization.
  await expect(
    page.locator("main.viewport canvas[data-scene-builds]"),
  ).toBeVisible({ timeout: sceneTimeout });
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  // The panel is lazy-loaded and its chat history is initialized separately.
  await expect(
    page
      .getByRole("complementary", { name: "Agente de proyecto" })
      .getByRole("button", { name: "Nuevo chat" }),
  ).toBeEnabled({ timeout: sceneTimeout });
}
async function send(page: Page, message: string) {
  await page.getByLabel("Mensaje para el agente").fill(message);
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
}

test("IndexedDB conserva dos escrituras simultáneas y se reconecta tras versionchange", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    type History = typeof import("../apps/desktop/src/agent/history");
    const url = "/src/agent/history.ts";
    const first: History = await import(url);
    const other: History = await import(url + "?qa=segunda-conexion");
    const project = "prueba-concurrencia";
    const chat = first.newChat(project);
    const entryA = { role: "user" as const, text: "Mensaje desde A" };
    const entryB = { role: "user" as const, text: "Mensaje desde B" };
    await Promise.all([
      first.appendChatEntry(chat, entryA),
      other.appendChatEntry(chat, entryB),
    ]);
    const [saved] = await first.listChats(project);
    if (!saved.title) throw Error("Falta el título del primer mensaje");
    // This Playwright profile contains only the synthetic conversation above.
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase("atelier-agent-chats");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () =>
        reject(Error("Quedaron conexiones IndexedDB abiertas"));
    });
    const after = await first.listChats(project);
    return { messages: saved.entries.map((entry) => entry.text).sort(), after };
  });
  expect(result).toEqual({
    messages: ["Mensaje desde A", "Mensaje desde B"],
    after: [],
  });
});

test("el agente prepara una estancia y cámara en un lote reversible", async ({
  page,
}) => {
  await openEmptyProjectAndAgent(page);
  const before = await snapshot(page);
  await send(page, "Construye un salón con vista guardada");
  const approve = page.getByRole("button", { name: "Aplicar cambios" });
  await expect(approve).toBeVisible();
  expect((await snapshot(page)).project.nodes).toEqual(before.project.nodes);
  await approve.click();
  await expect(
    page.getByText("Lote revisado por el estudio.", { exact: true }),
  ).toBeVisible();
  const edited = await snapshot(page);
  expect(
    edited.project.nodes.some((node) => node.name === "Salón de prueba"),
  ).toBe(true);
  expect(edited.project.views).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: "Desde la entrada",
        camera: expect.objectContaining({ fov: 45 }),
      }),
    ]),
  );
  expect(edited.diagnostic.undoDepth).toBe(before.diagnostic.undoDepth + 1);
  await page.getByTitle(/^Deshacer/).click();
  await expect
    .poll(async () => (await snapshot(page)).project.nodes)
    .toEqual(before.project.nodes);
  expect((await snapshot(page)).project.views).toEqual(before.project.views);
});

test("los chats se conservan al ocultar el panel, cambiar de proyecto y reabrir", async ({
  page,
}) => {
  await openEmptyProjectAndAgent(page);
  await page.getByLabel("Nombre del proyecto").fill("Proyecto A");
  await send(page, "Primera estancia");
  await expect(
    page.getByText("Respuesta de prueba: Primera estancia", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ocultar agente" }).click();
  await expect(page.getByLabel("Mensaje para el agente")).toBeHidden();
  await openAgent(page);
  await expect(
    page.getByText("Respuesta de prueba: Primera estancia", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Nuevo chat" }).click();
  await send(page, "Segunda estancia");
  await expect(
    page.getByText("Respuesta de prueba: Segunda estancia", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Volver a tus proyectos" }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page.getByLabel("Nombre del proyecto").fill("Proyecto B");
  await openAgent(page);
  await page.getByRole("button", { name: "Historial de chats" }).click();
  await expect(
    page.getByRole("button", { name: /Primera estancia|Segunda estancia/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Volver a tus proyectos" }).click();
  await page.reload();
  await page
    .locator("button.project-card")
    .filter({ hasText: "Proyecto A" })
    .click();
  await openAgent(page);
  await page.getByRole("button", { name: "Historial de chats" }).click();
  await expect(
    page.getByRole("button", { name: /Segunda estancia/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Primera estancia/ }).click();
  await expect(
    page.getByText("Respuesta de prueba: Primera estancia", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Respuesta de prueba: Segunda estancia", { exact: true }),
  ).toHaveCount(0);
});

test("cancelar una solicitud y reintentar tras un fallo del proveedor", async ({
  page,
}) => {
  await openEmptyProjectAndAgent(page);
  await send(page, "Espera de prueba");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Cancelar", exact: true }),
  ).toHaveCount(0);
  await send(page, "Provoca un error");
  await expect(
    page.getByText(/Proveedor de prueba temporalmente ocupado/),
  ).toBeVisible();
  await send(page, "Continúa");
  await expect(
    page.getByText("Respuesta de prueba: Continúa", { exact: true }),
  ).toBeVisible();
});

test("una llamada MCP descartada no sale del editor y solo la autorizada llega al servidor", async ({
  page,
}) => {
  await openEmptyProjectAndAgent(page);
  await page.getByText("Herramientas MCP", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Muestras de prueba" }).check();
  const calls: unknown[] = [];
  await page.exposeFunction("recordMcpCall", (call: unknown) =>
    calls.push(call),
  );
  await page.evaluate(() => {
    window.addEventListener("qa-mcp-call", (event) => {
      (
        window as unknown as { recordMcpCall(call: unknown): void }
      ).recordMcpCall((event as CustomEvent).detail);
    });
  });
  const prompt = "Consulta la muestra de roble";
  await send(page, prompt);
  const authorize = page.getByRole("button", { name: "Autorizar llamada" });
  await expect(authorize).toBeVisible();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    page.getByText("Solicitud cancelada.", { exact: true }),
  ).toBeVisible();
  await expect(authorize).toHaveCount(0);
  expect(calls).toEqual([]);
  await send(page, prompt);
  await expect(authorize).toBeVisible();
  await expect(
    page.getByText("Muestras de prueba · catalogo_muestras", { exact: true }),
  ).toBeVisible();
  expect(calls).toEqual([]);
  await page.getByRole("button", { name: "Descartar" }).click();
  await expect(
    page.getByText("Llamada MCP descartada.", { exact: true }),
  ).toBeVisible();
  expect(calls).toEqual([]);
  await send(page, prompt);
  await authorize.click();
  await expect(
    page.getByText("Muestra disponible: Roble QA-27.", { exact: true }),
  ).toBeVisible();
  expect(calls).toEqual([
    { name: "catalogo_muestras", args: { acabado: "roble" } },
  ]);
});

test("registra un segundo proveedor, lo usa para el chat y elimina la conexión", async ({
  page,
}) => {
  await openEmptyProjectAndAgent(page);
  const settings = page.getByRole("button", {
    name: "Conexiones",
    exact: true,
  });
  await settings.click();
  await page.getByLabel("Nombre", { exact: true }).fill("Segundo estudio");
  await page
    .getByLabel("URL del servicio")
    .fill("http://127.0.0.1:1/v1/chat/completions");
  await page.getByLabel("Modelo", { exact: true }).fill("segundo-modelo");
  await page.getByLabel("Clave API o token").fill("ejemplo-local");
  await page.getByRole("button", { name: "Guardar conexión" }).click();
  const saved = page.getByRole("button", { name: /Segundo estudio/ });
  await saved.click();
  await expect(page.getByLabel("Clave API o token")).toHaveValue("");
  await expect(
    page.getByRole("checkbox", { name: "Quitar clave guardada" }),
  ).toBeVisible();
  await settings.click();
  await page
    .getByLabel("Proveedor de IA")
    .selectOption({ label: "Segundo estudio" });
  await send(page, "Identifica el proveedor elegido");
  await expect(
    page.getByText("Modelo activo: segundo-modelo", { exact: true }),
  ).toBeVisible();
  await settings.click();
  await saved.click();
  await page.getByRole("button", { name: "Eliminar conexión" }).click();
  await page.getByRole("button", { name: "Confirmar eliminación" }).click();
  await expect(saved).toHaveCount(0);
  await settings.click();
  await expect(
    page.getByRole("option", { name: "Segundo estudio" }),
  ).toHaveCount(0);
  await send(page, "Identifica el proveedor elegido");
  await expect(
    page.getByText("Modelo activo: fixture", { exact: true }),
  ).toBeVisible();
});

test("adjunta la vista del salón y revisa una propuesta de cámara antes de descartarla", async ({
  page,
}, testInfo) => {
  await page.getByRole("button", { name: "Plantillas", exact: true }).click();
  await page.getByRole("button", { name: /Salón Serena/ }).click();
  const importDialog = page.getByRole("dialog", { name: "Importar modelo" });
  await importDialog
    .getByRole("button", { name: "Confirmar importación" })
    .click({ timeout: 45000 });
  await expect(importDialog).toBeHidden({ timeout: 45000 });
  await expect(
    page.getByRole("button", { name: /Sofá Lino/ }).first(),
  ).toBeVisible({ timeout: 45000 });
  await openAgent(page);
  await page.getByRole("button", { name: "Adjuntar vista" }).click();
  const image = page.getByAltText("Vista adjunta");
  await expect(image).toBeVisible({ timeout: 20000 });
  expect(
    await image.evaluate((el) => (el as HTMLImageElement).naturalWidth),
  ).toBe(640);
  await send(page, "Observa la luz del salón.");
  await expect(
    page.getByText("He recibido la vista del proyecto.", { exact: true }),
  ).toBeVisible();
  const before = await snapshot(page);
  await send(
    page,
    "Prepara una vista desde el sofá para presentar el salón al cliente.",
  );
  await expect(
    page.getByRole("button", { name: "Aplicar cambios" }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("salon-serena-agente.png"),
  });
  await page.getByRole("button", { name: "Descartar" }).click();
  await expect(
    page.getByText("Cambios descartados.", { exact: true }),
  ).toBeVisible();
  expect(await snapshot(page)).toEqual(before);
});
