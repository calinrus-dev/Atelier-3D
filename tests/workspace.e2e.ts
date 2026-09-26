import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  project: { nodes: { id: string; name: string; matrix: number[] }[] };
  selection: string[];
  diagnostic: { loaded: boolean; dirty: boolean };
};

const snapshot = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as {
        atelierAutomation: { snapshot(): Promise<Snapshot> };
      }
    ).atelierAutomation.snapshot(),
  );

test("workspace: selección actual, atajos, bloqueo y diálogos exclusivos", async ({
  page,
}) => {
  // First WebGL shader compilation on CI's software renderer can exceed 15s.
  page.setDefaultTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1200, height: 760 });
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  await page.getByRole("button", { name: /Proyecto vacío/ }).click();
  await page
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Crear estancia", exact: true })
    .click();
  await expect
    .poll(async () => (await snapshot(page)).diagnostic.loaded)
    .toBe(true);
  await page
    .getByRole("button", { name: "Abrir catálogo", exact: true })
    .click();
  await page.getByLabel("Buscar muebles incluidos").fill("Mesa auxiliar");
  await page
    .getByRole("button", { name: /^Colocar / })
    .first()
    .click();
  const canvas = page.locator("main.viewport canvas").first();
  await expect(canvas).toBeVisible();
  // Let the initial room framing animation settle before placing on the floor.
  await page.waitForTimeout(600);
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.66);
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.66);
  const inspector = page.locator(".contextual-inspector");
  const view = page.locator(".scene-viewport");
  await expect(inspector.getByLabel("Nombre", { exact: true })).toHaveValue(
    "Mesa auxiliar",
  );
  const initial = await snapshot(page);
  const id = initial.selection[0];
  const original = initial.project.nodes.find((node) => node.id === id)!.matrix;
  const matrix = async () =>
    (await snapshot(page)).project.nodes.find((node) => node.id === id)!.matrix;

  await view.focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect.poll(matrix).not.toEqual(original);
  const moved = await matrix();
  await page.keyboard.press("Control+z");
  await expect.poll(matrix).toEqual(original);
  await page.keyboard.press("Control+y");
  await expect.poll(matrix).toEqual(moved);

  // Typing a rotation shortcut in a field must never rotate the furniture.
  await inspector.getByLabel("Nombre", { exact: true }).focus();
  await page.keyboard.press("]");
  expect(await matrix()).toEqual(moved);
  await inspector.getByText("Visibilidad y bloqueo", { exact: true }).click();
  await inspector
    .getByLabel("Bloquear transformación", { exact: true })
    .check();
  await view.focus();
  await page.keyboard.press("Alt+ArrowRight");
  await page.keyboard.press("]");
  expect(await matrix()).toEqual(moved);

  await inspector
    .getByLabel("Bloquear transformación", { exact: true })
    .uncheck();
  await view.focus();
  await page.keyboard.press("Control+d");
  await expect
    .poll(async () => (await snapshot(page)).project.nodes.length)
    .toBeGreaterThan(initial.project.nodes.length);
  const duplicated = await snapshot(page);
  expect(duplicated.selection).not.toEqual([id]);
  // Delete must use the new selection, rather than a captured pre-duplication one.
  await view.focus();
  await page.keyboard.press("Delete");
  await expect
    .poll(async () => (await snapshot(page)).project.nodes.length)
    .toBe(initial.project.nodes.length);
  expect(
    (await snapshot(page)).project.nodes.some((node) => node.id === id),
  ).toBe(true);

  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Editar secuencia…", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Secuencia de vídeo", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await view.focus();
  await page.keyboard.press("Control+s");
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  expect((await snapshot(page)).diagnostic.dirty).toBe(false);
  expect(errors).toEqual([]);
});
