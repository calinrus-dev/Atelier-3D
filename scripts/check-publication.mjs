import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const report = {};
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  const remote = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1") &&
      !r.url().startsWith("blob:") &&
      !r.url().startsWith("data:")
    )
      remote.push(r.url());
  });
  await page.goto("http://127.0.0.1:4178/publicacion-final/");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Arcilla", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Arcilla", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: "examples/publicacion-desktop.png" });
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: `examples/publicacion-${width}.png` });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Lino", exact: true }).click();
  }
  await page.goto("http://127.0.0.1:4178/reproductor.html");
  const video = page.locator("video");
  await video.evaluate(async (v) => {
    v.muted = true;
    await v.play();
  });
  await page.waitForFunction(
    () => document.querySelector("video").currentTime > 1,
  );
  report.playback = await video.evaluate((v) => ({
    width: v.videoWidth,
    height: v.videoHeight,
    duration: v.duration,
    time: v.currentTime,
    readyState: v.readyState,
  }));
  await page.screenshot({ path: "examples/video-reproduccion.png" });
  report.errors = errors;
  report.externalRequests = remote;
  expect(errors).toEqual([]);
  expect(remote).toEqual([]);
  await writeFile(
    "examples/publication-qa.json",
    JSON.stringify(report, null, 2),
  );
  console.log(report);
} finally {
  await browser.close();
}
