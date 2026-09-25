import { chromium, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
  errors = [],
  remote = [];
const report = { version: "0.5.0", date: new Date().toISOString() };
p.on("pageerror", (e) => errors.push(e.message));
p.on("request", (r) => {
  if (!/^(http:\/\/127\.0\.0\.1|blob:|data:)/.test(r.url()))
    remote.push(r.url());
});
try {
  await p.goto("http://127.0.0.1:4178/publicacion-0.5/");
  await expect(p.locator("canvas")).toBeVisible();
  const manifest = JSON.parse(
    await readFile("examples/publicacion-0.5/manifest.json", "utf8"),
  );
  expect(manifest.scene.nodes.filter((n) => n.roomConfig)).toHaveLength(5);
  await p.screenshot({ path: "examples/apartment-0.5/published-editor.png" });
  await p.getByRole("button", { name: "Recorrer", exact: true }).click();
  await expect(p.getByLabel("Altura de ojos")).toBeVisible();
  await p.getByLabel("Altura de ojos").fill("1.8");
  expect(await p.getByLabel("Altura de ojos").inputValue()).toBe("1.8");
  const viewport = p.locator(".scene-viewport");
  await viewport.focus();
  await p.keyboard.down("KeyW");
  await p.waitForTimeout(400);
  await p.keyboard.up("KeyW");
  await p.screenshot({ path: "examples/apartment-0.5/published-walk.png" });
  report.walk = true;
  await p.getByRole("button", { name: "Escena", exact: true }).click();
  report.mobile = [];
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height });
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    report.mobile.push({ width, height });
  }
  await p.setContent(
    '<video muted controls src="http://127.0.0.1:4178/apartment-0.5/recorrido.mp4"></video>',
  );
  await p.locator("video").evaluate((v) => v.play());
  await p.waitForFunction(
    () => document.querySelector("video").currentTime > 1,
  );
  report.playback = await p
    .locator("video")
    .evaluate((v) => ({
      width: v.videoWidth,
      height: v.videoHeight,
      time: v.currentTime,
      readyState: v.readyState,
    }));
  expect(report.playback.width).toBe(1280);
  expect(report.playback.height).toBe(720);
  expect(errors).toEqual([]);
  expect(remote).toEqual([]);
  report.errors = errors;
  report.remoteRequests = remote;
  report.pass = true;
} finally {
  await writeFile(
    "examples/apartment-publication-0.5-qa.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
console.log(report);
