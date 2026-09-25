import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const b = await chromium.launch({ channel: "msedge", headless: true }),
  context = await b.newContext(),
  p = await context.newPage(),
  helper = await context.newPage();
try {
  await p.setViewportSize({ width: 1440, height: 960 });
  await p.goto("http://127.0.0.1:1420");
  await p.locator(".template-card").first().click();
  await expect(p.locator("canvas")).toBeVisible();
  await p.waitForTimeout(700);
  await p.getByRole("button", { name: "Vista abierta", exact: true }).click();
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  const doc = await p.evaluate(() => {
    const id = JSON.parse(localStorage.getItem("atelier-recents"))[0].id;
    return JSON.parse(localStorage.getItem("atelier-project-" + id));
  });
  await helper.goto("http://127.0.0.1:1420/qa.html");
  await helper.waitForFunction(() => !!window.qa);
  const canvas = await p.locator("canvas").boundingBox();
  const point = await helper.evaluate(
    async ({ doc, canvas }) => {
      const q = window.qa,
        cache = new q.AssetCache(q.readAsset),
        built = await q.buildScene(doc, cache),
        n = doc.nodes.find((n) => n.catalogId === "sheenchair"),
        object = built.map.get(n.id),
        v = new q.Box3().setFromObject(object).getCenter(new q.Vector3()),
        c = new q.PerspectiveCamera(
          doc.camera.fov,
          canvas.width / canvas.height,
          0.02,
          1000,
        );
      c.position.set(...doc.camera.position);
      c.lookAt(...doc.camera.target);
      c.updateMatrixWorld(true);
      v.project(c);
      built.dispose();
      await cache.dispose();
      return {
        name: n.name,
        x: canvas.x + ((v.x + 1) * canvas.width) / 2,
        y: canvas.y + ((1 - v.y) * canvas.height) / 2,
      };
    },
    { doc, canvas },
  );
  await p.mouse.click(point.x, point.y);
  await expect(p.locator(".tree-node.selected")).toHaveText(point.name);
  await expect(p.locator(".tree-toggle[aria-expanded=true]")).toHaveCount(1);
  await p.getByRole("button", { name: "Vista abierta", exact: true }).click();
  await p.screenshot({ path: "examples/exterior-picking.png" });
  await writeFile(
    "examples/picking-qa.json",
    JSON.stringify(
      { pass: true, exteriorShellClick: point, onlyRoomExpanded: true },
      null,
      2,
    ),
  );
  console.log(point);
} finally {
  await b.close();
}
