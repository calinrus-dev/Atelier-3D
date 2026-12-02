import { expect, test, type Page } from "@playwright/test";
import type {
  Message,
  ToolDefinition,
} from "../apps/desktop/src/agent/transport";

type Request = { messages: Message[]; tools: ToolDefinition[] };
async function openSerena(page: Page) {
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: "Plantillas", exact: true }).click();
  await page.getByRole("button", { name: /Salón Serena/ }).click();
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  await expect(
    page.getByRole("button", { name: /Sofá Lino/ }).first(),
  ).toBeVisible();
}
async function send(page: Page, prompt: string) {
  await page.getByLabel("Mensaje para el agente").fill(prompt);
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
}
async function interceptProvider(page: Page) {
  const fixture =
    "/@fs/" +
    process.cwd().replaceAll("\\", "/") +
    "/tests/fixtures/agent-study-model.ts";
  await page.route(/\/src\/agent\/transport\.ts(?:\?.*)?$/, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: "export * from " + JSON.stringify(fixture) + ";",
    }),
  );
  const requests: Request[] = [];
  await page.exposeFunction("recordStudioRequest", (req: Request) => {
    requests.push(req);
  });
  await page.addInitScript(() => {
    window.addEventListener("qa-study-model", (event) => {
      (
        window as unknown as { recordStudioRequest(req: Request): void }
      ).recordStudioRequest((event as CustomEvent<Request>).detail);
    });
  });
  return requests;
}
function results(requests: Request[], id: string) {
  const message = requests
    .flatMap((r) => r.messages)
    .find((m) => m.role === "tool" && m.tool_call_id === id);
  expect(message, "Resultado de la herramienta " + id).toBeDefined();
  return JSON.parse(String(message!.content));
}
const financialTools = ["get_budget_summary", "compare_proposals"];
const privatePrompt =
  "Compara las propuestas para el expediente privado SERENA-QA.";

test("el agente coloca dos huecos tras aprobar un lote y conserva la estancia si se solapan", async ({
  page,
}) => {
  const requests = await interceptProvider(page);
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  async function snapshot() {
    return page.evaluate(async () =>
      (
        window as unknown as {
          atelierAutomation: {
            snapshot(): Promise<{
              project: { nodes: import("../packages/document").SceneNode[] };
              diagnostic: { undoDepth: number };
            }>;
          };
        }
      ).atelierAutomation.snapshot(),
    );
  }
  const before = await snapshot();
  await send(page, "Traza un despacho con puerta y ventana.");
  const approve = page.getByRole("button", { name: "Aplicar cambios" });
  await expect(approve).toBeVisible();
  expect((await snapshot()).project.nodes).toEqual(before.project.nodes);
  await approve.click();
  await expect(
    page.getByText("Despacho, puerta y ventana aplicados.", { exact: true }),
  ).toBeVisible();
  const applied = await snapshot();
  expect(applied.diagnostic.undoDepth).toBe(before.diagnostic.undoDepth + 1);
  const room = applied.project.nodes.find(
    (n) => n.name === "Despacho de prueba",
  )!;
  expect(room.roomConfig?.openings).toMatchObject([
    { kind: "door", offset: 0.4, width: 1 },
    { kind: "window", offset: 3, width: 1.4 },
  ]);
  await send(page, "Mueve la ventana sobre la puerta.");
  await expect(
    page.getByText("Se mantiene la posición original de los dos huecos.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(results(requests, "medir-tramo").walls).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ side: "north", length: 8 }),
    ]),
  );
  expect(results(requests, "solapar").error).toMatch(/solap/i);
  expect((await snapshot()).project.nodes).toEqual(applied.project.nodes);
  expect((await snapshot()).diagnostic.undoDepth).toBe(
    applied.diagnostic.undoDepth,
  );
  await page.getByTitle(/^Deshacer/).click();
  await expect
    .poll(async () => (await snapshot()).project.nodes)
    .toEqual(before.project.nodes);
});

test("Salón Serena autoriza un único envío de presupuesto y mantiene en el chat local los importes", async ({
  page,
}, testInfo) => {
  const requests = await interceptProvider(page);
  await openSerena(page);
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  const share = page.getByRole("checkbox", {
    name: "Compartir presupuesto en este envío",
  });
  await expect(share).not.toBeChecked();
  await page.getByText("Herramientas MCP", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Muestras de prueba" }).check();
  await send(page, "Consulta sin autorización");
  await expect(
    page.getByText("Consulta sin datos económicos.", { exact: true }),
  ).toBeVisible();
  expect(requests[0].tools.map((t) => t.function.name)).toEqual(
    expect.arrayContaining([expect.stringMatching(/^mcp_/)]),
  );
  for (const req of requests) {
    for (const tool of financialTools)
      expect(req.tools.map((t) => t.function.name)).not.toContain(tool);
  }
  expect(results(requests, "denegada")).toHaveProperty("error");

  const start = requests.length;
  await share.check();
  await send(page, privatePrompt);
  await expect(
    page
      .locator(".agent-entry.assistant")
      .filter({ hasText: "Importes autorizados: 1450 y 1720 EUR." }),
  ).toBeVisible();
  await expect(share).not.toBeChecked();
  const commercial = requests.slice(start);
  const evidence = page
    .locator(".agent-budget-evidence")
    .filter({ hasText: "Diferencia" });
  await expect(evidence).toContainText("+270,00");
  await evidence.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("asesoria-serena.png") });
  for (const req of commercial) {
    const names = req.tools.map((t) => t.function.name);
    expect(names).toEqual(expect.arrayContaining(financialTools));
    expect(names).not.toContain("edit_scene");
    expect(names.some((n) => n.startsWith("mcp_"))).toBe(false);
  }
  expect(results(commercial, "lino")).toMatchObject({
    label: "Lino natural",
    currency: "EUR",
    total: 1450,
    rooms: {
      items: expect.arrayContaining([
        expect.objectContaining({ name: "Salón Serena", subtotal: 1450 }),
      ]),
    },
  });
  expect(results(commercial, "verde")).toMatchObject({
    label: "Terciopelo verde",
    currency: "EUR",
    total: 1720,
    rooms: {
      items: expect.arrayContaining([
        expect.objectContaining({ name: "Salón Serena", subtotal: 1720 }),
      ]),
    },
  });
  const comparison = results(commercial, "comparar");
  expect(comparison).toMatchObject({
    sameCurrency: true,
    delta: { subtotal: 270, tax: 0, total: 270 },
    rooms: {
      items: expect.arrayContaining([
        expect.objectContaining({ name: "Salón Serena", delta: 270 }),
      ]),
    },
    lines: {
      total: 1,
      items: [
        expect.objectContaining({
          roomName: "Salón Serena",
          delta: 270,
          left: expect.objectContaining({ quantity: 1, unitPrice: 1450 }),
          right: expect.objectContaining({ quantity: 1, unitPrice: 1720 }),
        }),
      ],
    },
  });
  expect(JSON.stringify(commercial.map((r) => r.messages))).not.toMatch(
    /DEMO-LINO|DEMO-VERDE/,
  );

  const after = requests.length;
  await send(page, "Continúa con la luz del salón.");
  await expect(
    page.getByText("Sigo con el diseño.", { exact: true }),
  ).toBeVisible();
  for (const req of requests.slice(after)) {
    const names = req.tools.map((t) => t.function.name);
    for (const tool of financialTools) expect(names).not.toContain(tool);
    const context = JSON.stringify(req.messages);
    expect(context).not.toMatch(
      /SERENA-QA|Importes autorizados|\b1450\b|\b1720\b/,
    );
  }
  await expect(page.getByText(privatePrompt, { exact: true })).toBeVisible();
  const secondShare = requests.length;
  await share.check();
  await send(page, "Revisa solo el diseño de la estancia.");
  await expect(
    page
      .locator(".agent-entry.assistant")
      .filter({ hasText: "Sigo con el diseño." }),
  ).toHaveCount(2);
  expect(requests.slice(secondShare)).toHaveLength(1);
  expect(JSON.stringify(requests[secondShare].messages)).not.toMatch(
    /SERENA-QA|Importes autorizados|\b1450\b|\b1720\b/,
  );
  await share.check();
  const provider = page.getByLabel("Proveedor de IA");
  await provider.selectOption({ label: "Segundo proveedor de estudio" });
  await expect(share).not.toBeChecked();
  await provider.selectOption({ label: "Proveedor de prueba" });
  await expect(share).not.toBeChecked();
  await share.check();
  await page.getByRole("button", { name: "Nuevo chat" }).click();
  await expect(share).not.toBeChecked();
});

test("el comparador desglosa por estancia la única variación de 270 EUR del Salón Serena", async ({
  page,
}, testInfo) => {
  const expectBudget = expect.configure({ timeout: 60000 });
  await page.setViewportSize({ width: 1100, height: 740 });
  await openSerena(page);
  await page.getByRole("button", { name: "Propuestas", exact: true }).click();
  await page
    .getByRole("button", { name: /Comparar y gestionar escenarios/ })
    .click();
  const dialog = page.getByRole("dialog", { name: "Escenarios" });
  // This case exercises the commercial table. The Serena comparison also covers the curtain.
  await dialog
    .getByRole("combobox", { name: /^Comparación/ })
    .selectOption("switch");
  const summary = dialog.locator(".budget-comparison");
  const euros = new Intl.NumberFormat("es", {
    style: "currency",
    currency: "EUR",
  });
  const amounts = [1450, 1720, 270].map((n) => euros.format(n));
  const roomButton = page.getByRole("button", {
    name: "Salón Serena",
    exact: true,
  });
  const room = summary.getByRole("row").filter({ has: roomButton });
  await expectBudget(room.getByRole("cell")).toHaveText(amounts);
  const selectRoom = room.getByRole("button", {
    name: "Salón Serena",
    exact: true,
  });
  await selectRoom.click({ timeout: 60000 });
  await expectBudget(selectRoom).toHaveAttribute("aria-pressed", "true");
  const details = summary.locator("details").filter({
    has: page.locator("summary").filter({ hasText: "Partidas que cambian" }),
  });
  await expectBudget(details.locator("summary")).toContainText("Salón Serena");
  await expectBudget(details).toHaveAttribute("open", "");
  const changed = details.getByRole("row", { name: /Sofá/ });
  await expectBudget(changed).toHaveCount(1);
  await expectBudget(changed.getByRole("cell")).toContainText([
    "Partida modificada",
    ...amounts,
  ]);
  await page.screenshot({ path: testInfo.outputPath("partidas-serena.png") });
  await expectBudget(
    summary.getByRole("row", { name: /Total con impuestos/ }).getByRole("cell"),
  ).toHaveText(amounts);
});
