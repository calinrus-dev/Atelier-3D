import { chromium, expect } from "@playwright/test";
import { cp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

// Use short CDP connections: an uninterrupted native render may outlive CDP.
const report = { version: "0.2.0", date: new Date().toISOString() };
const connect = () => chromium.connectOverCDP("http://127.0.0.1:9224");
let browser = await connect();
try {
  let page = browser.contexts()[0].pages()[0];
  page.setDefaultTimeout(30000);
  if (await page.locator(".editor").count())
    await page.locator(".brand.compact").click();
  await page
    .getByRole("button", { name: /Salón Serena · Demo verificada/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await page.getByRole("button", { name: /Configurador web ↗/ }).click();
  await expect(page.frameLocator("iframe").locator("canvas")).toBeVisible();
  await page
    .frameLocator("iframe")
    .getByRole("button", { name: "Sillón Oliva", exact: true })
    .click();
  await expect(
    page
      .frameLocator("iframe")
      .getByRole("button", { name: "Sillón Oliva", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const folder = (
    await page.locator(".presentation-overlay header small").innerText()
  ).split(" · servidor local")[0];
  const output = path.resolve("examples/publicacion-final");
  if (path.dirname(output) !== path.resolve("examples"))
    throw Error("Destino fuera de ejemplos");
  await rm(output, { recursive: true, force: true });
  await cp(folder, output, { recursive: true });
  report.publicationAndVariant = true;
  await page
    .getByRole("button", { name: "Volver al editor", exact: true })
    .click();
  await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await page.getByRole("button", { name: "Exportar PNG", exact: true }).click();
  await expect(
    page.getByText("PNG renderizado a la resolución de salida.", {
      exact: true,
    }),
  ).toBeVisible();
  await cp(
    await page.locator(".output-result p").innerText(),
    "examples/render-720p.png",
  );
  const png = await readFile("examples/render-720p.png");
  expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1280, 720]);
  report.png = { width: 1280, height: 720, bytes: png.length };
  await page
    .getByRole("dialog")
    .locator("select")
    .first()
    .selectOption("1280x720");
  const started = Date.now();
  await page.getByRole("button", { name: "Exportar MP4", exact: true }).click();
  await browser.close();
  browser = null;
  const root = path.join(
    process.env.APPDATA,
    "local.atelier3d.desktop/exports",
  );
  let verified;
  while (Date.now() - started < 240000 && !verified) {
    for (const dir of await readdir(root)) {
      if (!dir.startsWith("recorrido-")) continue;
      const verificationFile = path.join(root, dir, "verification.json");
      try {
        if ((await stat(verificationFile)).mtimeMs < started) continue;
        const verification = JSON.parse(
          await readFile(verificationFile, "utf8"),
        );
        const file = path.join(root, dir, "recorrido.mp4");
        await stat(file);
        verified = { file, verification };
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    if (!verified) await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  if (!verified) throw Error("No se completó el MP4 en cuatro minutos");
  const stream = verified.verification.streams[0];
  expect([
    stream.width,
    stream.height,
    stream.nb_read_frames,
    stream.r_frame_rate,
    Number(stream.duration),
  ]).toEqual([1280, 720, "150", "30/1", 5]);
  expect(stream.codec_name).toBe("h264");
  execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", verified.file, "-f", "null", "-"],
    { windowsHide: true },
  );
  await cp(verified.file, "examples/recorrido-720p.mp4");
  await writeFile(
    "examples/video-verification.json",
    JSON.stringify(verified.verification, null, 2),
  );
  report.video = {
    file: "recorrido-720p.mp4",
    verification: verified.verification,
    fullDecode: true,
  };
  browser = await connect();
  page = browser.contexts()[0].pages()[0];
  await expect(
    page.getByText("MP4 terminado y validado por FFprobe.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await page.screenshot({ path: "examples/native-release-0.2.png" });
  await writeFile(
    "examples/release-0.2-qa.json",
    JSON.stringify(report, null, 2),
  );
  console.log(report);
} finally {
  if (browser) await browser.close();
}
