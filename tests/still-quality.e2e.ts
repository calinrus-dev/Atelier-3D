import { expect, test, type Page } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import type * as Harness from "./still-quality-browser";

async function browser<K extends keyof typeof Harness>(
  page: Page,
  name: K,
  ...args: Parameters<(typeof Harness)[K]>
) {
  await page.goto(
    (process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420") + "/qa.html",
  );
  const module =
    "/@fs/" +
    process.cwd().replaceAll("\\", "/") +
    "/tests/still-quality-browser.ts";
  const result = await page.evaluate(
    async ([module, name, args]) => (await import(module))[name](...args),
    [module, name, args] as const,
  );
  console.log(name, JSON.stringify(result));
  return result as Awaited<ReturnType<(typeof Harness)[K]>>;
}

test("a PNG resolves detail that multisampling cannot", async ({ page }) => {
  const { sizes, error } = await browser(page, "supersampling");
  expect(sizes).toEqual([
    [320, 180],
    [320, 180],
    [320, 180],
  ]);
  expect(error.still).toBeLessThan(error.live * 0.6);
  expect(error.video).toBeLessThan(error.live * 0.85);
  expect(error.still).toBeLessThan(error.video);
});

test("mirrors follow the output size and the largest visible area", async ({
  page,
}) => {
  const { center, still, video, behind } = await browser(page, "mirrors");
  expect.soft(still).toHaveLength(4);
  expect.soft(still.map((m) => m.name)).toContain("large");
  expect.soft(center[0]).toBeGreaterThan(center[1] + 60);
  for (const { size, samples } of still) {
    expect.soft(size).toEqual([1280, 720]);
    expect.soft(samples).toBeGreaterThan(0);
  }
  for (const { size, samples } of video) {
    expect.soft(samples).toBeGreaterThan(0);
    expect.soft(size[0]).toBeGreaterThan(512);
    expect.soft(size[0]).toBeLessThan(1280);
  }
  expect.soft(behind).not.toContain("large");
});

test("lamp shadows sharpen for the capture and return to their size", async ({
  page,
}) => {
  const result = await browser(page, "shadows");
  const [live, still, video] = result.during;
  expect(live).toEqual([512, 512]);
  expect.soft(still).toEqual([2048, 2048]);
  expect.soft(video).toEqual([1024, 1024]);
  expect.soft(result.edges.still).toBeLessThan(result.edges.live * 0.75);
  expect(result.after).toEqual([512, 512]);
  expect(result.failure).toBe("broken object");
  expect(result.afterFailure).toEqual([512, 512]);
  expect(result.transmission).toBe(1);
});

test("dimension lines keep their strength on a transparent PNG", async ({
  page,
}) => {
  const { live, still, corner, visible } = await browser(page, "measurements");
  expect(live).toBeGreaterThan(0);
  expect(still).toBeGreaterThan(live * 0.9);
  expect(corner).toBe(0);
  expect(visible).toBe(true);
});

test("a 4K export stays inside the drawing buffer budget", async ({ page }) => {
  const { ultra, clamped } = await browser(page, "large");
  expect(ultra.size).toEqual([3840, 2160]);
  expect(ultra.lost).toBe(false);
  expect(ultra.error).toBe(0);
  expect(ultra.canvas[0]).toBeGreaterThan(3840);
  expect(ultra.canvas[0] * ultra.canvas[1]).toBeLessThanOrEqual(5760 * 3240);
  expect(clamped.size).toEqual([640, 360]);
  expect(clamped.canvas).toEqual([640, 360]);
});

test("each tier costs more than the previous one and frees its buffers", async ({
  page,
}) => {
  const { live, video, still, again, leaked } = await browser(
    page,
    "cost",
    1280,
    720,
    5,
  );
  expect(live.canvas).toEqual([1280, 720]);
  expect(video.canvas).toEqual([1920, 1080]);
  expect(still.canvas).toEqual([2560, 1440]);
  // Alternating tiers replaces buffers instead of accumulating them.
  expect(again).toEqual([video.textures, still.textures]);
  expect(leaked).toBe(0);
});

test("the policy respects the limits of the GPU", async () => {
  const policy = await import("../packages/viewer-runtime/still-quality");
  const { still, video, live } = policy.outputTiers;
  expect(policy.renderScale(still, 1920, 1080, 16384)).toBe(2);
  expect(policy.renderScale(still, 3840, 2160, 16384)).toBe(1.5);
  expect(policy.renderScale(still, 7680, 4320, 16384)).toBe(1);
  expect(policy.renderScale(still, 1920, 1080, 2048)).toBe(1);
  expect(policy.renderScale(video, 1920, 1080, 16384)).toBe(1.5);
  expect(policy.renderScale(video, 3840, 2160, 16384)).toBe(1);
  expect(policy.renderScale(live, 1920, 1080, 16384)).toBe(1);

  expect(policy.mirrorSize(still, 3840, 2160, 1, 16384)).toEqual([3840, 2160]);
  const [width, height] = policy.mirrorSize(still, 3840, 2160, 4, 16384)!;
  expect(width * height * 4).toBeLessThanOrEqual(3840 * 2160);
  expect(policy.mirrorSize(still, 3840, 2160, 1, 2048)![0]).toBe(2048);
  expect(policy.mirrorSize(live, 1920, 1080, 1, 16384)).toBeNull();

  const lamp = { size: 512, faces: 6 },
    sun = { size: 2048, faces: 1 };
  const grow = (lights: (typeof lamp)[], max = 16384) =>
    policy.shadowSizes(still, lights, 1920, max);
  expect(grow([lamp, sun])).toEqual([2048, 4096]);
  expect(grow([...Array(8).fill(lamp), sun])).toEqual([
    ...Array(8).fill(1024),
    4096,
  ]);
  expect(grow([lamp, sun], 1024)).toEqual([1024, 2048]);
  expect(policy.shadowSizes(still, [lamp], 480, 16384)).toEqual([512]);

  const gl = (samples: number[] | null, extensions: string[]) =>
    ({
      getExtension: (name: string) => (extensions.includes(name) ? {} : null),
      getInternalformatParameter: () => samples && new Int32Array(samples),
    }) as unknown as WebGL2RenderingContext;
  const float = ["EXT_color_buffer_float"];
  expect(policy.supportedSamples(gl([8, 4, 2], float), 4)).toBe(4);
  expect(policy.supportedSamples(gl([2], float), 4)).toBe(2);
  expect(policy.supportedSamples(gl([], float), 4)).toBe(0);
  expect(policy.supportedSamples(gl(null, float), 4)).toBe(0);
  expect(policy.supportedSamples(gl([4], []), 4)).toBe(0);

  const camera = new PerspectiveCamera(90, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const square = (half: number, x: number, z: number) =>
    [
      [-half, -half],
      [half, -half],
      [half, half],
      [-half, half],
    ].map(([u, v]) => new Vector3(x + u, v, z));
  expect(policy.visibleArea(square(1, 0, -2), camera)).toBeCloseTo(0.25);
  expect(policy.visibleArea(square(1, 2, -2), camera)).toBeCloseTo(0.125);
  expect(policy.visibleArea(square(50, 0, -2), camera)).toBeCloseTo(1);
  expect(policy.visibleArea(square(1, 0, 2), camera)).toBe(0);
});
