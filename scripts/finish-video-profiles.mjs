import { chromium, expect } from "@playwright/test";
import { readFile, writeFile, cp } from "node:fs/promises";
import path from "node:path";
const root = path.join(process.env.APPDATA, "local.atelier3d.desktop/exports");
const report = [];
async function record(folder, resolution) {
  const verification = JSON.parse(
    await readFile(path.join(folder, "verification.json"), "utf8"),
  );
  const stream = verification.streams[0];
  expect(`${stream.width}x${stream.height}`).toBe(resolution);
  expect(stream.codec_name).toBe("h264");
  expect(stream.nb_read_frames).toBe("150");
  expect(Number(stream.duration)).toBe(5);
  const file = path.join(folder, "recorrido.mp4");
  await cp(
    file,
    `examples/recorrido-${resolution === "1280x720" ? "720p" : resolution}.mp4`,
  );
  report.push({ resolution, file, verification });
  await writeFile(
    "examples/video-profiles-qa.json",
    JSON.stringify(report, null, 2),
  );
  console.log("Validado", resolution);
}
await record(
  path.join(root, "recorrido-988feea0-77da-489a-a1a6-04a16e532538"),
  "1280x720",
);
await record(
  path.join(root, "recorrido-d0878bae-75ab-4db5-9548-8f908686537c"),
  "1920x1080",
);
const browser = await chromium.connectOverCDP("http://127.0.0.1:9224");
const page = browser.contexts()[0].pages()[0];
try {
  if (!(await page.getByRole("dialog").isVisible()))
    await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  for (const resolution of ["720x1280", "1080x1080"]) {
    await page
      .getByRole("dialog")
      .locator("select")
      .first()
      .selectOption(resolution);
    await page
      .getByRole("button", { name: "Exportar MP4", exact: true })
      .click();
    await expect(
      page.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
    ).toBeVisible({ timeout: 240000 });
    await record(
      path.dirname(await page.locator(".output-result p").innerText()),
      resolution,
    );
  }
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  if (await page.locator(".library-drawer").count())
    await page
      .getByRole("button", { name: "Biblioteca de modelos", exact: true })
      .click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
} finally {
  await browser.close();
}
