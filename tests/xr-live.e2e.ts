import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Project } from "../packages/document";
import type * as Harness from "./xr-harness";

/** The published viewer in an emulated Quest 3. It proves the logic of the
 * session; comfort, frame rate and real hands still need a real headset. */
type Wearer = ReturnType<typeof Harness.wearer>;
declare const wearer: Wearer;

const harness =
  "/@fs/" + process.cwd().replaceAll("\\", "/") + "/tests/xr-harness.tsx";
const builds = (page: Page) =>
  page.locator("canvas").first().getAttribute("data-scene-builds");
const near = (actual: number[], expected: number[], margin: number) =>
  Math.hypot(...actual.map((v, i) => v - expected[i])) < margin;

async function publish(page: Page, extraViews: Project["views"] = []) {
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.evaluate(
    async ([url, views]) => {
      const module: typeof Harness = await import(url as string);
      await module.showXR((doc) => {
        doc.views!.push(...(views as NonNullable<Project["views"]>));
      });
    },
    [harness, extraViews] as const,
  );
  await expect.poll(() => builds(page), { timeout: 90000 }).toBe("1");
}
async function enterVR(page: Page) {
  await page.getByRole("button", { name: "Recorrer", exact: true }).click();
  await page.getByRole("button", { name: "VR", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => wearer.labels().length), { timeout: 60000 })
    .toBeGreaterThan(3);
}

test("VR: editar el sofá por partes, moverlo con el mando y deshacer sin reconstruir la escena", async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await publish(page);
  await enterVR(page);
  // The tools introduce themselves, beside the line of sight.
  expect(await page.evaluate(() => wearer.labels()[0])).toContain("Gatillo");
  await page.evaluate(() => wearer.tap("Cerrar"));

  const colours = () =>
    page.evaluate(() => ({
      seat: wearer.colour("Fabric_Seat_1", "Sofá Lino"),
      leg: wearer.colour("Legs_-1_1", "Sofá Lino"),
      cushion: wearer.colour("Cushion_Left", "Sofá Lino"),
    }));
  const original = await colours();
  await page.evaluate(async () => {
    await wearer.aim(
      wearer.centre("Fabric_Seat_1") as [number, number, number],
    );
    await wearer.press();
  });
  const opened = await page.evaluate(() => wearer.labels());
  expect(opened.slice(0, 2)).toEqual(["Sofá Lino", "Tapicería ›"]);
  await page.evaluate(() => wearer.tap("Terciopelo verde"));
  await expect
    .poll(colours, { timeout: 30000 })
    .toEqual({ ...original, seat: "#355e4b" });
  await page.evaluate(() => wearer.tap("Deshacer"));
  await expect.poll(colours, { timeout: 30000 }).toEqual(original);
  await page.evaluate(() => wearer.tap("Rehacer"));
  await expect.poll(async () => (await colours()).seat).toBe("#355e4b");
  await page.evaluate(() => wearer.tap("Cerrar"));

  // Grip, carry, turn with the stick, let go.
  const centre = () => page.evaluate(() => wearer.centre("Sofá Lino"));
  const start = await centre();
  await page.evaluate(async () => {
    const at = wearer.centre("Fabric_Seat_1");
    await wearer.aim([at[0], at[1], at[2]]);
    await wearer.button("squeeze", 1);
    for (let i = 1; i <= 12; i++)
      await wearer.aim([at[0] - 0.05 * i, at[1], at[2] + 0.02 * i]);
    await wearer.stick(1);
    await wearer.stick(0);
    await wearer.frames(20);
    await wearer.button("squeeze", 0);
  });
  await expect
    .poll(async () => (await centre())[0])
    .toBeLessThan(start[0] - 0.3);
  await page.evaluate(() => wearer.press("b-button"));
  await expect.poll(async () => near(await centre(), start, 0.01)).toBe(true);
  expect(await builds(page)).toBe("1");

  // Taking the headset off carries on walking from the same spot.
  const eye = await page.evaluate(() => wearer.eye().position);
  await page.evaluate(() => wearer.end());
  await expect
    .poll(async () => {
      const camera = await page.evaluate(() => wearer.screenCamera());
      return near([camera[0], camera[2]], [eye[0], eye[2]], 0.05);
    })
    .toBe(true);
  expect(errors).toEqual([]);
});

test("VR: las cámaras dejan de pie, compensan el cuerpo y no cierran la sesión", async ({
  page,
}) => {
  test.setTimeout(240000);
  await publish(page, [
    {
      id: "alta",
      name: "Exterior alto",
      mode: "scene",
      published: true,
      camera: { position: [6, 5, 7], target: [0, 0.6, -1], fov: 40 },
    },
    {
      id: "planta",
      name: "Planta",
      mode: "plan",
      published: true,
      camera: {
        position: [0, 8, 0],
        target: [0, 0, 0],
        fov: 38,
        projection: "orthographic",
        verticalSpan: 6,
      },
    },
  ]);
  await enterVR(page);
  const eye = () => page.evaluate(() => wearer.eye());
  await page.evaluate(() => wearer.walk(0.6, 0.5, Math.PI / 2));
  expect(await page.evaluate(() => wearer.labels())).not.toContain("Planta");
  await page.evaluate(() => wearer.tap("Sofá y mesa"));
  await expect
    .poll(async () => {
      const { position, ahead } = await eye();
      // The nearest free spot to the saved camera, looking at the sofa.
      return (
        Math.hypot(position[0] - 1.65, position[2] - 1.15) < 0.4 &&
        ahead[0] < -0.4 &&
        ahead[2] < -0.6
      );
    })
    .toBe(true);
  await page.evaluate(() => wearer.tap("Exterior alto"));
  await expect
    .poll(async () => (await eye()).position[0], { timeout: 20000 })
    .toBeGreaterThan(2);
  expect((await eye()).position[1]).toBeLessThan(2);

  // Somebody at the desk picks a plan camera: it must not end the session.
  await page.evaluate(() =>
    [...document.querySelectorAll<HTMLButtonElement>(".tour-chapters button")]
      .find((b) => b.textContent === "Planta")!
      .click(),
  );
  await expect
    .poll(async () => Math.abs((await eye()).position[0]), { timeout: 20000 })
    .toBeLessThan(1);
  expect(await page.evaluate(() => wearer.presenting())).toBe(true);
});

test("web: volver a una cámara, capítulos a pie, historial y descarga de cambios", async ({
  page,
}) => {
  test.setTimeout(240000);
  await publish(page);
  const camera = () => page.evaluate(() => wearer.screenCamera());
  const rail = page.locator(".camera-rail");
  await rail.getByRole("button", { name: /Sofá y mesa/ }).click();
  await expect
    .poll(async () => near(await camera(), [1.65, 1.28, 1.15], 0.02))
    .toBe(true);
  await page.locator(".scene-viewport").focus();
  await page.keyboard.down("Shift");
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () => near(await camera(), [1.65, 1.28, 1.15], 0.1))
    .toBe(false);
  await page.keyboard.up("ArrowRight");
  await page.keyboard.up("Shift");
  await rail.getByRole("button", { name: /Sofá y mesa/ }).click();
  await expect
    .poll(async () => near(await camera(), [1.65, 1.28, 1.15], 0.02))
    .toBe(true);

  await page
    .locator(".tour-chapters")
    .getByRole("button", { name: "Recorrido" })
    .click();
  await expect
    .poll(async () => near(await camera(), [1.95, 1.65, 1.55], 0.05))
    .toBe(true);
  await page.getByRole("button", { name: "Escena", exact: true }).click();
  await rail.getByRole("button", { name: /Vista general/ }).click();
  await expect
    .poll(async () => near(await camera(), [2.78, 1.56, 2.1], 0.02))
    .toBe(true);

  // Orbit first: an edit must leave the visitor's own framing alone.
  await page.locator(".scene-viewport").focus();
  await page.keyboard.press("Shift+ArrowLeft");
  await page.waitForTimeout(500);
  const framing = await camera();
  const box = (await page.locator("canvas").first().boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.5);
  const panel = page.locator(".floating-variants.live");
  await expect(panel.locator("strong")).toHaveText("Sofá Lino");
  await panel.getByRole("button", { name: "Terciopelo azul" }).click();
  await expect(page.getByText("Tus cambios · 1")).toBeVisible();
  await page.waitForTimeout(600);
  expect(near(await camera(), framing, 0.001)).toBe(true);
  expect(await builds(page)).toBe("1");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Guardar mis cambios" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^atelier-cambios-.*\.json$/);
  // Only the sofa's upholstery: a published room is not one big piece.
  const changes: { nodes: { name: string }[] } = JSON.parse(
    await readFile(await download.path(), "utf8"),
  );
  expect(changes.nodes).toHaveLength(10);
  expect(changes.nodes.every((n) => n.name.startsWith("Fabric_"))).toBe(true);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".visit-changes")).toHaveCount(0);
});
