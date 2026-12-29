import { writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

type Harness = typeof import("./photo-parity-browser");

async function open(page: Page) {
  // Vite refuses worker files outside the checkout, where a linked worktree keeps
  // node_modules. The library ships the same worker as one self-contained file.
  await page.route("**/generateMeshBVH.worker.js*", (route) =>
    route.fulfill({
      path: "node_modules/three-mesh-bvh/src/workers/generateMeshBVH.bundled.worker.js",
      contentType: "text/javascript",
    }),
  );
  await page.goto(
    (process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420") + "/qa.html",
  );
  return (
    "/@fs/" +
    process.cwd().replaceAll("\\", "/") +
    "/tests/photo-parity-browser.ts"
  );
}

async function compare(page: Page, mood: string) {
  const module = await open(page);
  const result = await page.evaluate(
    async ([module, mood]) => ((await import(module)) as Harness).compare(mood),
    [module, mood],
  );
  const info = test.info();
  for (const name of ["viewport", "photo"] as const) {
    const path = info.outputPath(`${mood}-${name}.png`);
    await writeFile(path, Buffer.from(result[name].png, "base64"));
    await info.attach(`${mood}-${name}`, { path, contentType: "image/png" });
  }
  const { viewport, photo } = result;
  const difference = Object.fromEntries(
    Object.entries(viewport.means).map(([area, { luminance }]) => [
      area,
      photo.means[area].luminance / luminance - 1,
    ]),
  );
  const report = {
    viewport: { ...viewport, png: undefined },
    photo: { ...photo, png: undefined },
    difference,
  };
  console.log(
    mood,
    JSON.stringify(report, (_, v) =>
      typeof v === "number" ? Number(v.toFixed(4)) : v,
    ),
  );
  return report;
}

for (const mood of ["day", "evening"])
  test(`an HD photo shows the ${mood} exterior at the viewport radiance`, async ({
    page,
  }) => {
    const { viewport, photo, difference } = await compare(page, mood);
    for (const area of ["sky", "trees", "ground"])
      expect(viewport.means[area].pixels).toBeGreaterThan(100);
    expect(Math.abs(difference.exterior)).toBeLessThan(0.15);
    expect(Math.abs(difference.sky)).toBeLessThan(0.05);
    expect(Math.abs(difference.trees)).toBeLessThan(0.15);
    // Rasterized rough ground reflects more at grazing angles than the traced one. Shade
    // is left out: the viewport shadow map ends near the building.
    expect(Math.abs(difference.ground)).toBeLessThan(0.35);
    if (mood === "day") return;
    const warmth = ({ rgb }: { rgb: number[] }) => rgb[0] / rgb[2];
    const sky = warmth(photo.means.sky);
    expect(sky).toBeGreaterThan(2);
    expect(Math.abs(sky / warmth(viewport.means.sky) - 1)).toBeLessThan(0.05);
    for (const [red, , blue] of [photo.sun, viewport.sun]) {
      expect(red).toBeGreaterThan(245);
      expect(red).toBeGreaterThan(blue);
    }
  });

test("a photo cuts and releases the expanded exterior", async ({ page }) => {
  const module = await open(page);
  for (const kind of ["garden", "urban"] as const) {
    const result = await page.evaluate(
      async ([module, kind]) =>
        ((await import(module)) as Harness).resources(kind as "garden"),
      [module, kind],
    );
    console.log(kind, result);
    expect(result.meshes).toBe(1 + result.instanced);
    expect(result.instanced).toBeGreaterThan(30);
    expect(result.released).toBe(result.owned);
    expect(result.left).toBe(0);
    expect(result.cutDepth[0]).toBeLessThan(-10);
    expect(result.cutDepth[1]).toBeLessThan(0.001);
  }
});
