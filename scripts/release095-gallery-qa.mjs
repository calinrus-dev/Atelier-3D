import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const b = await chromium.connectOverCDP("http://127.0.0.1:9224"),
  p = b.contexts()[0].pages()[0],
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.keyboard.press("Escape");
  await p
    .getByRole("button", { name: "Ver exportaciones", exact: true })
    .click();
  await p.locator(".output-gallery select").first().selectOption("pdf");
  await p
    .locator(".output-list article")
    .first()
    .getByRole("button", { name: "Ver", exact: true })
    .click();
  await expect(p.locator("iframe.output-pdf")).toBeVisible();
  const url = await p.locator("iframe.output-pdf").getAttribute("src");
  const response = await fetch(url);
  expect(response.headers.get("content-type")).toContain("application/pdf");
  expect((await response.text()).startsWith("%PDF-")).toBe(true);
  await p.waitForTimeout(700);
  await p.screenshot({ path: "examples/release-0.9.5/galeria-pdf.png" });
  await p.getByRole("button", { name: "Cerrar vista previa" }).click();
  await p.locator(".output-gallery select").first().selectOption("mp4");
  await p
    .locator(".output-list article")
    .first()
    .getByRole("button", { name: "Ver", exact: true })
    .click();
  await p.locator(".output-media video").evaluate(async (video) => {
    video.muted = true;
    await video.play();
  });
  await p.waitForFunction(() => {
    const v = document.querySelector(".output-media video");
    return v?.currentTime > 0.1 && v.readyState >= 2;
  });
  const playback = await p
    .locator(".output-media video")
    .evaluate((v) => ({
      duration: v.duration,
      time: v.currentTime,
      width: v.videoWidth,
      height: v.videoHeight,
    }));
  expect(playback.width).toBe(1280);
  await p.screenshot({ path: "examples/release-0.9.5/galeria-video.png" });
  await p.getByRole("button", { name: "Cerrar vista previa" }).click();
  await p.keyboard.press("Escape");
  expect(errors).toEqual([]);
  await writeFile(
    "examples/release-0.9.5/gallery.json",
    JSON.stringify({ pass: true, pdf: true, playback, errors }, null, 2),
  );
  console.log("Galería: PDF servido y MP4 reproducido");
} finally {
  await b.close();
}
