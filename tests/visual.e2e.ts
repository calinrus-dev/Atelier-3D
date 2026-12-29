import {
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { Mutation } from "./visual-browser";

// Regenerate after an intended visual change and review every image in the diff:
//   CI=1 npm run test:web -- tests/visual.e2e.ts --update-snapshots=all
type Shot = { width: number; height: number; png: string; rgba: string };
type Region = [x: number, y: number, width: number, height: number];

async function browser<T>(
  page: Page,
  name: "capture" | "decode",
  ...args: unknown[]
) {
  if (!page.url().endsWith("/qa.html"))
    await page.goto(
      (process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420") + "/qa.html",
    );
  const module =
    "/@fs/" + process.cwd().replaceAll("\\", "/") + "/tests/visual-browser.ts";
  return page.evaluate(
    async ([module, name, args]) => (await import(module))[name](...args),
    [module, name, args] as const,
  ) as Promise<T>;
}
const capture = (page: Page, scene: string, mutation?: Mutation) =>
  browser<{ main: Shot; zenith: Shot; open: Shot }>(
    page,
    "capture",
    scene,
    mutation,
  );

/** Mean sRGB of a region, 0 to 255. */
function mean(
  shot: Shot,
  [left, top, width, height]: Region = [0, 0, shot.width, shot.height],
) {
  const data = Buffer.from(shot.rgba, "base64");
  const total = [0, 0, 0];
  for (let y = top; y < top + height; y++)
    for (let x = left; x < left + width; x++)
      for (let c = 0; c < 3; c++)
        total[c] += data[(y * shot.width + x) * 4 + c];
  return total.map((sum) => sum / (width * height));
}
/** Relative luminance of the mean colour of a region, 0 to 1. */
function luminance(shot: Shot, region?: Region) {
  const [r, g, b] = mean(shot, region).map(
    (v) => ((v / 255 + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Differences between 12 px tiles: edge and path tracing noise cancels, light and colour do not. */
function difference(actual: Shot, golden: Shot) {
  expect([actual.width, actual.height]).toEqual([golden.width, golden.height]);
  const tiles: number[] = [];
  for (let y = 0; y < actual.height; y += 12)
    for (let x = 0; x < actual.width; x += 12) {
      const a = mean(actual, [x, y, 12, 12]);
      const b = mean(golden, [x, y, 12, 12]);
      tiles.push(Math.max(...a.map((v, c) => Math.abs(v - b[c]))));
    }
  return {
    average: tiles.reduce((sum, v) => sum + v, 0) / tiles.length,
    worst: Math.max(...tiles),
  };
}

const goldenPath = (scene: string) => test.info().snapshotPath(`${scene}.png`);
const golden = (page: Page, scene: string) =>
  browser<Shot>(page, "decode", readFileSync(goldenPath(scene), "base64"));

// Repeated runs reach 0.09 on average and 7.4 in one apartment tile, where door frames
// overlap. Another photo seed reaches 0.56. The weakest mutation below averages 0.77.
const limits = { average: 0.7, worst: 10 };
const matches = (d: ReturnType<typeof difference>) =>
  d.average <= limits.average && d.worst <= limits.worst;

async function verify(page: Page, scene: string) {
  const shots = await capture(page, scene);
  const body = Buffer.from(shots.main.png, "base64");
  const info = test.info();
  await info.attach(scene, { body, contentType: "image/png" });
  if (info.config.updateSnapshots === "all") {
    mkdirSync(dirname(goldenPath(scene)), { recursive: true });
    writeFileSync(goldenPath(scene), body);
  }
  const found = difference(shots.main, await golden(page, scene));
  console.log(scene, found);
  expect
    .soft(
      matches(found),
      `${scene} differs from its golden: ${JSON.stringify(found)}`,
    )
    .toBe(true);
  return shots;
}

test("Serena by day keeps a blue zenith over the room", async ({ page }) => {
  const { zenith } = await verify(page, "serena-day");
  const [red, green, blue] = mean(zenith, [172, 88, 40, 40]);
  expect(blue).toBeGreaterThan(green + 40);
  expect(green).toBeGreaterThan(red + 40);
  expect(luminance(zenith, [172, 88, 40, 40])).toBeGreaterThan(0.07);
});

test("a window shows the sky at its direct radiance", async ({ page }) => {
  const { main, open } = await verify(page, "window-day");
  const sky: Region = [188, 86, 10, 16];
  const [red, , blue] = mean(open, sky);
  expect(blue).toBeGreaterThan(red + 8);
  const ratio = luminance(main, sky) / luminance(open, sky);
  console.log("glass to sky", ratio);
  expect(ratio).toBeGreaterThan(0.8);
  expect(ratio).toBeLessThan(1.05);
});

test("the apartment stands on green ground under a bright sky", async ({
  page,
}) => {
  const { main } = await verify(page, "apartment-day");
  const [red, green, blue] = mean(main, [40, 180, 60, 20]);
  expect(green).toBeGreaterThan(Math.max(red, blue) + 10);
  expect(luminance(main, [150, 2, 60, 12])).toBeGreaterThan(
    luminance(main, [40, 180, 60, 20]) * 3,
  );
});

test("water, glass and mirror transmit and reflect", async ({ page }) => {
  const { main } = await verify(page, "glass-water-mirror");
  const [poolRed, , poolBlue] = mean(main, [70, 160, 100, 10]);
  expect(poolBlue).toBeGreaterThan(poolRed + 40);
  expect(luminance(main, [125, 58, 60, 40])).toBeGreaterThan(0.06);
  const [reflectedRed, , reflectedBlue] = mean(main, [164, 110, 10, 6]);
  expect(reflectedRed).toBeGreaterThan(reflectedBlue + 15);
  const [paneRed, , paneBlue] = mean(main, [250, 105, 14, 40]);
  expect(paneBlue).toBeGreaterThan(paneRed + 40);
});

test("lamps light a night far darker than the day", async ({ page }) => {
  const { main, zenith } = await verify(page, "night-lamps");
  const ratio = luminance(main) / luminance(await golden(page, "serena-day"));
  console.log("night to day", ratio);
  expect(ratio).toBeLessThan(0.15);
  expect(ratio).toBeGreaterThan(0.02);
  const [red, , blue] = mean(main);
  expect(red).toBeGreaterThan(blue * 2);
  expect(luminance(zenith)).toBeLessThan(0.01);
});

test("a small HD photo resolves light, water and glass", async ({ page }) => {
  test.setTimeout(240000);
  // Vite refuses worker files outside the checkout, where a linked worktree keeps
  // node_modules. The library ships the same worker as one self-contained file.
  await page.route("**/generateMeshBVH.worker.js*", (route) =>
    route.fulfill({
      path: "node_modules/three-mesh-bvh/src/workers/generateMeshBVH.bundled.worker.js",
      contentType: "text/javascript",
    }),
  );
  const { main } = await verify(page, "photo-small");
  expect(luminance(main, [55, 18, 90, 8])).toBeGreaterThan(0.3);
  const [poolRed, , poolBlue] = mean(main, [30, 75, 60, 16]);
  expect(poolBlue).toBeGreaterThan(poolRed + 20);
  const [boxRed, , boxBlue] = mean(main, [127, 50, 6, 18]);
  expect(boxBlue).toBeGreaterThan(boxRed + 40);
});

test("the goldens reject 10% less exposure and an inverted sky", async ({
  page,
}) => {
  for (const scene of ["serena-day", "window-day", "night-lamps"])
    for (const mutation of ["exposure", "sky"] as const) {
      const { main } = await capture(page, scene, mutation);
      const found = difference(main, await golden(page, scene));
      console.log(scene, mutation, found);
      expect(matches(found), `${scene} accepts the ${mutation} mutation`).toBe(
        false,
      );
    }
});

test("the goldens fit in 1 MiB", () => {
  const folder = dirname(goldenPath("any"));
  const sizes = readdirSync(folder).map((f) => statSync(join(folder, f)).size);
  expect(sizes).toHaveLength(6);
  expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThanOrEqual(
    2 ** 20,
  );
});
