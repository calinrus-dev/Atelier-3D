import { expect, test, type Page } from "@playwright/test";
import type { Opening } from "../packages/document/spatial";
import type { SceneNode } from "../packages/document";

async function roomOpenings(page: Page): Promise<Opening[]> {
  return page.evaluate(async () => {
    const api = (
      window as unknown as {
        atelierAutomation: {
          snapshot(): Promise<{ project: { nodes: SceneNode[] } }>;
        };
      }
    ).atelierAutomation;
    const doc = (await api.snapshot()).project;
    return doc.nodes.find((n) => n.roomConfig)?.roomConfig?.openings ?? [];
  });
}
test("dos huecos en el mismo tramo conservan identidad, distancia desde el final y reapertura", async ({
  page,
}, testInfo) => {
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page.getByLabel("Nombre del proyecto").fill("Reforma de estudio");
  page.setDefaultTimeout(15000);
  await page.getByRole("tab", { name: "Estancia", exact: true }).click();
  await page
    .getByRole("button", { name: "+ Nueva estancia", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Nueva estancia" });
  const width = dialog.getByLabel("Ancho interior", { exact: true });
  await width.fill("8");
  await width.press("Enter");
  await dialog
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  const panel = page.locator("details.architecture-panel").filter({
    has: page.locator("summary").filter({ hasText: "Puertas y ventanas" }),
  });
  await panel.locator("summary").first().click();
  const wall = panel.getByLabel("Tramo de pared");
  const north = wall.locator("option").filter({ hasText: /Norte/ }).first();
  const wallId = await north.getAttribute("value");
  expect(wallId).toBeTruthy();
  await wall.selectOption(wallId!);
  const kind = panel.getByLabel("Tipo de hueco");
  const add = panel.getByRole("button", { name: "+ Añadir hueco" });
  await kind.selectOption("door");
  await add.click();
  await expect.poll(async () => (await roomOpenings(page)).length).toBe(1);
  const [door] = await roomOpenings(page);
  await kind.selectOption("window");
  await add.click();
  await expect.poll(async () => (await roomOpenings(page)).length).toBe(2);
  const [original, windowOpening] = await roomOpenings(page);
  expect(original).toEqual(door);
  expect(windowOpening).toMatchObject({ kind: "window", wall: door.wall });
  expect(windowOpening.id).not.toBe(door.id);
  const windowRow = panel
    .locator("details.opening-item")
    .filter({ has: page.locator("summary").filter({ hasText: /Ventana/ }) });
  await windowRow.locator("summary").click();
  const fromEnd = windowRow.getByLabel("Distancia al final");
  await fromEnd.fill("0.25");
  await fromEnd.press("Enter");
  const [unchanged, adjusted] = await roomOpenings(page);
  expect(unchanged).toEqual(door);
  expect(adjusted.id).toBe(windowOpening.id);
  expect(adjusted.offset + adjusted.width + 0.25).toBeCloseTo(8, 3);
  await page.screenshot({ path: testInfo.outputPath("huecos-norte.png") });
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Volver a tus proyectos" }).click();
  await page
    .locator("button.project-card")
    .filter({ hasText: "Reforma de estudio" })
    .click();
  expect(await roomOpenings(page)).toEqual([door, adjusted]);
});
