import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const expect = baseExpect.configure({ timeout: 30000 }),
  b = await chromium.connectOverCDP("http://127.0.0.1:9224"),
  p = b.contexts()[0].pages()[0];
p.setDefaultTimeout(30000);
const report = {
  version: "0.9.5",
  date: new Date().toISOString(),
  errors: [],
  consoleErrors: [],
};
p.on("pageerror", (e) => report.errors.push(e.message));
p.on("console", (e) => {
  if (e.type() === "error") report.consoleErrors.push(e.text());
});
const invoke = (command, args = {}) =>
  p.evaluate(
    ({ command, args }) => window.__TAURI_INTERNALS__.invoke(command, args),
    { command, args },
  );
try {
  await mkdir("examples/release-0.9.5", { recursive: true });
  expect((await invoke("app_info")).version).toBe("0.9.5");
  const license = await invoke("license_status");
  expect(license.active).toBe(true);
  report.activationPreserved = true;
  const originalProjects = await invoke("recent_projects");
  report.originalProjectIds = originalProjects.map((x) => x.id);
  await p.keyboard.press("Escape");
  if (await p.locator(".editor").count())
    await p.getByRole("button", { name: "Volver a tus proyectos" }).click();
  await p.getByRole("button", { name: "Plantillas", exact: true }).click();
  await p.locator(".template-card").first().click();
  await p.locator(".tree-add").first().waitFor();
  const name = "QA 0.9.5 · Exportación " + Date.now();
  await p.getByLabel("Nombre del proyecto", { exact: true }).fill(name);
  await p.getByLabel("Nombre del proyecto", { exact: true }).press("Tab");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  const recent = await invoke("recent_projects"),
    entry = recent.find((x) => x.name === name);
  if (!entry) throw Error("Proyecto QA no guardado");
  report.projectId = entry.id;
  await p.locator('.tree-node[draggable="true"]').first().click();
  await p.getByText("Ficha y presupuesto", { exact: true }).click();
  await p.getByLabel("Asignar precio", { exact: true }).check();
  const price = p.getByLabel("Precio por unidad", { exact: true });
  await price.fill("125.55");
  await price.press("Enter");
  await p.keyboard.press("Control+k");
  await p
    .getByRole("combobox", { name: "Buscar una acción" })
    .fill("presupuesto");
  await p.keyboard.press("Enter");
  await expect(
    p.getByRole("dialog", { name: "Presupuesto", exact: true }),
  ).toBeVisible();
  await p
    .getByRole("button", { name: "Exportar presupuesto PDF", exact: true })
    .click();
  await expect(
    p.getByText("PDF guardado. Disponible en el historial de exportaciones.", {
      exact: true,
    }),
  ).toBeVisible();
  const pdf = (await invoke("output_list")).find(
    (o) => o.kind === "pdf" && o.projectId === entry.id,
  );
  expect(pdf).toBeTruthy();
  report.pdf = pdf.path;
  await copyFile(pdf.path, "examples/release-0.9.5/presupuesto-native.pdf");
  expect((await readFile(pdf.path)).subarray(0, 5).toString()).toBe("%PDF-");
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await p.getByLabel("Duración (s)", { exact: true }).fill("2");
  await p.getByLabel("FPS", { exact: false }).selectOption("24");
  await p.getByLabel("Resolución", { exact: false }).selectOption("1280x720");
  await p.getByLabel("Ambiente sonoro suave en MP4", { exact: true }).check();
  await p.getByRole("button", { name: "Exportar MP4", exact: true }).click();
  await expect(
    p.getByRole("button", { name: "Exportar MP4", exact: true }),
  ).toBeEnabled({ timeout: 120000 });
  const video = (await invoke("output_list")).find(
    (o) => o.kind === "mp4" && o.projectId === entry.id,
  );
  expect(video).toBeTruthy();
  report.video = video.path;
  await copyFile(video.path, "examples/release-0.9.5/recorrido-native.mp4");
  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-count_frames",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        video.path,
      ],
      { encoding: "utf8" },
    ),
  );
  const v = probe.streams.find((s) => s.codec_type === "video"),
    a = probe.streams.find((s) => s.codec_type === "audio");
  expect(v.codec_name).toBe("h264");
  expect(Number(v.nb_read_frames)).toBe(48);
  expect(a.codec_name).toBe("aac");
  expect(Number(probe.format.duration)).toBeCloseTo(2, 1);
  execFileSync("ffmpeg", ["-v", "error", "-i", video.path, "-f", "null", "-"], {
    stdio: "pipe",
  });
  report.videoProbe = { video: v, audio: a, duration: probe.format.duration };
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  const doc = await invoke("read_project", { id: entry.id });
  expect(doc.nodes.some((n) => n.commercial?.unitPrice === 125.55)).toBe(true);
  expect(doc.film.soundtrack).toBe(true);
  const checkpoints = (await invoke("recovery_list")).filter(
    (c) => c.id === entry.id,
  );
  expect(checkpoints.length).toBeGreaterThan(0);
  const restored = await invoke("recovery_restore", {
    id: entry.id,
    key: checkpoints[0].key,
  });
  expect(restored.id).not.toBe(entry.id);
  expect((await invoke("read_project", { id: entry.id })).name).toBe(name);
  report.recoveryCopy = true;
  report.recoveredId = restored.id;
  await p.getByRole("button", { name: "Exportar ↗", exact: true }).click();
  await p.getByRole("button", { name: /Enlace publicado y QR/ }).click();
  await p
    .getByLabel("Dirección de la publicación")
    .fill("http://localhost:1234");
  await expect(p.getByRole("alert").filter({ hasText: "HTTPS" })).toBeVisible();
  await p
    .getByLabel("Dirección de la publicación")
    .fill("https://example.com/atelier-qa");
  await expect(p.getByAltText("Código QR de la publicación")).toBeVisible();
  await p.getByRole("button", { name: "Guardar QR", exact: true }).click();
  await expect(
    p.getByText("QR guardado en el historial de exportaciones.", {
      exact: true,
    }),
  ).toBeVisible();
  report.qr = true;
  await p.keyboard.press("Escape");
  await p.screenshot({ path: "examples/release-0.9.5/native-editor.png" });
  expect((await invoke("license_status")).active).toBe(true);
  for (const original of originalProjects)
    expect((await invoke("read_project", { id: original.id })).id).toBe(
      original.id,
    );
  expect(report.errors).toEqual([]);
  expect(report.consoleErrors).toEqual([]);
  report.pass = true;
  console.log("Native 0.9.5: PDF, MP4 H264/AAC, recuperación y QR verificados");
} catch (e) {
  report.pass = false;
  report.failure = String(e);
  console.log((await p.locator("body").innerText()).slice(-7000));
  await p.screenshot({ path: "examples/release-0.9.5/native-error.png" });
  throw e;
} finally {
  await writeFile(
    "examples/release-0.9.5/native.json",
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
