import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const b = await chromium.launch({ channel: "msedge", headless: true }),
  p = await b.newPage({ viewport: { width: 1440, height: 960 } }),
  report = { date: new Date().toISOString() };
try {
  await p.goto("http://127.0.0.1:1420/qa.html");
  await p.waitForFunction(() => !!window.qa);
  report.templates = await p.evaluate(async () => {
    const q = window.qa,
      out = [];
    for (const t of q.roomTemplates) {
      const d = await q.makeTemplate(t),
        cache = new q.AssetCache(q.readAsset),
        built = await q.buildScene(d, cache);
      const room = d.nodes.find((n) => n.roomConfig);
      out.push({
        id: t.id,
        models: d.nodes.filter((n) => n.catalogId).length,
        dimensions: room.roomConfig,
        finite: [...built.map.values()].every((o) =>
          o.matrixWorld.elements.every(Number.isFinite),
        ),
      });
      built.dispose();
      await cache.dispose();
    }
    return out;
  });
  expect(report.templates).toHaveLength(7);
  expect(report.templates.every((t) => t.finite)).toBe(true);
  report.catalogDimensions = await p.evaluate(async () => {
    const q = window.qa,
      manifest = await (await fetch("/catalog/manifest.json")).json(),
      out = [];
    for (const item of manifest.items) {
      const loaded = await q.loadGLB(
        await (await fetch("/catalog/" + item.file)).arrayBuffer(),
      );
      const size = new q.Box3()
          .setFromObject(loaded.root)
          .getSize(new q.Vector3())
          .toArray(),
        error = Math.max(
          ...size.map((v, i) => Math.abs(v - item.dimensions[i])),
        );
      out.push({ id: item.id, actual: size, declared: item.dimensions, error });
      q.disposeSource(loaded.root);
    }
    return out;
  });
  expect(
    Math.max(...report.catalogDimensions.map((d) => d.error)),
  ).toBeLessThan(0.0001);
  await p.goto("http://127.0.0.1:1420");
  await p.locator(".template-card").filter({ hasText: "Dormitorio" }).click();
  await p.locator(".room-dimensions summary").click();
  await p
    .getByRole("textbox", { name: "Altura libre", exact: true })
    .fill("3.2");
  await p
    .getByRole("textbox", { name: "Altura libre", exact: true })
    .press("Enter");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  const doc = await p.evaluate(() =>
    JSON.parse(
      localStorage.getItem(
        "atelier-project-" +
          JSON.parse(localStorage.getItem("atelier-recents"))[0].id,
      ),
    ),
  );
  expect(
    doc.nodes.find((n) => n.catalogId === "kenney-ceilingFan").matrix[13],
  ).toBeCloseTo(2.82);
  report.ceilingAttachment = true;
  await p.getByRole("button", { name: "Añadir pared", exact: true }).click();
  await p.waitForTimeout(600);
  const box = await p.locator("canvas").boundingBox();
  await p.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55);
  await p.keyboard.down("Shift");
  await p.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.55);
  await p.keyboard.up("Shift");
  await expect(p.locator(".placement-bar")).toHaveCount(0);
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  const wall = await p.evaluate(() =>
    JSON.parse(
      localStorage.getItem(
        "atelier-project-" +
          JSON.parse(localStorage.getItem("atelier-recents"))[0].id,
      ),
    ).nodes.find((n) => n.surfaceRole === "wall"),
  );
  expect(wall).toBeTruthy();
  expect(wall.parentId).toBe(doc.nodes.find((n) => n.roomConfig).id);
  expect(Math.abs(wall.matrix[2])).toBeLessThan(1e-6);
  report.wallDrawing = true;
  await p.getByRole("button", { name: "Añadir estancia", exact: true }).click();
  await p.getByRole("button", { name: "Crear estancia", exact: true }).click();
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  const after = await p.evaluate(() =>
    JSON.parse(
      localStorage.getItem(
        "atelier-project-" +
          JSON.parse(localStorage.getItem("atelier-recents"))[0].id,
      ),
    ),
  );
  expect(after.nodes.filter((n) => n.roomConfig)).toHaveLength(2);
  expect(
    after.nodes.find((n) => n.name === "Estancia 2").matrix[12],
  ).toBeGreaterThan(4.5);
  report.secondRoom = true;
  await p.screenshot({ path: "examples/second-room-qa.png" });
  report.pass = true;
  console.log(
    JSON.stringify({
      templates: report.templates.length,
      dimensions: report.catalogDimensions.length,
      ceilingAttachment: report.ceilingAttachment,
      wallDrawing: report.wallDrawing,
      secondRoom: report.secondRoom,
    }),
  );
} finally {
  await writeFile(
    "examples/studio-geometry-qa.json",
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
