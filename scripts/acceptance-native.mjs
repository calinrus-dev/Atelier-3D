import metadata from "../package.json" with { type: "json" };
import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const expect = baseExpect.configure({ timeout: 30000 }),
  phase = process.argv[2] ?? "prepare";
const browser = await chromium.connectOverCDP("http://127.0.0.1:9224"),
  page = browser.contexts()[0].pages()[0];
page.setDefaultTimeout(30000);
const invoke = (command, args = {}) =>
  page.evaluate(
    ({ command, args }) => window.__TAURI_INTERNALS__.invoke(command, args),
    { command, args },
  );
const file = ".local-test/native-acceptance.json";
const report =
  phase === "prepare"
    ? { version: metadata.version, started: new Date().toISOString(), errors: [] }
    : JSON.parse(await readFile(file, "utf8"));
page.on("pageerror", (e) => report.errors.push(e.message));
const command = async (text) => {
  await page.keyboard.press("Escape");
  if (text === "pendientes") {
    await page.getByRole("button", { name: "Exportar ↗", exact: true }).click();
    await page
      .getByRole("button", { name: "Exportaciones pendientes…", exact: true })
      .click();
    return;
  }
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Buscar una acción" }).fill(text);
  await page.keyboard.press("Enter");
};
try {
  await mkdir("test-results/native", { recursive: true });
  expect((await invoke("app_info")).version).toBe(metadata.version);
  expect((await invoke("license_status")).active).toBe(true);
  if (phase === "prepare") {
    report.originalProjects = (await invoke("recent_projects")).map(
      (p) => p.id,
    );
    const fixture = JSON.parse(
      await readFile(".local-test/native-fixture.json", "utf8"),
    );
    report.projectId = fixture.document.id;
    report.fixture = fixture.report;
    await page.evaluate(async (f) => {
      for (const [hash, data] of Object.entries(f.assets)) {
        if (
          (await window.__TAURI_INTERNALS__.invoke("store_asset", { data })) !==
          hash
        )
          throw Error("hash mismatch");
      }
      await window.__TAURI_INTERNALS__.invoke("save_project", {
        document: f.document,
        thumbnail: null,
      });
    }, fixture);
    await page.reload();
    const skip = page.getByRole("button", { name: "Ahora no", exact: true });
    try {
      await skip.waitFor({ timeout: 5000 });
      await skip.click();
    } catch {}
    await page
      .getByRole("button", { name: /Verificación 1.0 · Piso/ })
      .first()
      .click();
    await expect(page.locator("main.viewport canvas").first()).toBeVisible();
    report.job = await invoke("video_enqueue", {
      spec: {
        width: 1920,
        height: 1080,
        fps: 24,
        frames: 216,
        mp4: true,
        quality: "balanced",
        soundtrack: true,
        volume: 0.25,
      },
      snapshot: {
        document: fixture.document,
        source: "sequence",
        orbitDegrees: 90,
        transparent: false,
      },
    });
    report.second = await invoke("video_enqueue", {
      spec: {
        width: 480,
        height: 270,
        fps: 24,
        frames: 24,
        mp4: true,
        quality: "balanced",
        soundtrack: false,
        volume: 0,
      },
      snapshot: {
        document: fixture.document,
        source: "orbit",
        orbitDegrees: 45,
        transparent: false,
      },
    });
    await invoke("video_queue_order", { ids: [report.second, report.job] });
    await invoke("video_queue_order", { ids: [report.job, report.second] });
    await command("pendientes");
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const progress = document.querySelector(".video-progress progress");
        const pause = [...document.querySelectorAll("button")].find(
          (b) => b.textContent === "Pausar cola",
        );
        if (progress?.value > 5 && pause && !pause.disabled) {
          observer.disconnect();
          pause.click();
        }
      });
      observer.observe(document.body, {
        subtree: true,
        attributes: true,
        childList: true,
      });
    });
    await page
      .getByRole("button", { name: "Exportar cola en orden", exact: true })
      .click();
    console.log("Cola iniciada; pausa programada después de seis fotogramas");
    await expect
      .poll(
        async () =>
          (await invoke("video_pending")).find((j) => j.id === report.job)
            ?.next ?? 0,
        { timeout: 180000 },
      )
      .toBeGreaterThan(5);
    await expect(
      page.getByRole("button", { name: "Exportar cola en orden", exact: true }),
    ).toBeEnabled({ timeout: 60000 });
    const jobs = await invoke("video_pending");
    report.pausedFrame = jobs.find((j) => j.id === report.job).next;
    expect(report.pausedFrame).toBeLessThan(216);
    const changed = await invoke("read_project", { id: report.projectId });
    changed.lighting.exposure = 0.55;
    changed.name = "Verificación 1.0 · Proyecto modificado";
    await invoke("save_project", { document: changed, thumbnail: null });
    report.queueFrozen = true;
    await page.screenshot({ path: "test-results/native/queue-paused.png" });
  } else if (phase === "resume" || phase === "verify") {
    if (phase === "resume") {
      const jobs = await invoke("video_pending");
      expect(
        jobs
          .filter((j) => [report.job, report.second].includes(j.id))
          .map((j) => j.id),
      ).toEqual([report.job, report.second]);
      expect(jobs.find((j) => j.id === report.job).next).toBe(
        report.pausedFrame,
      );
      report.restartedQueue = true;
      const skip = page.getByRole("button", { name: "Ahora no", exact: true });
      try {
        await skip.waitFor({ timeout: 5000 });
        await skip.click();
      } catch {}
      await page
        .getByRole("button", { name: /Verificación 1.0 ·/ })
        .first()
        .click();
      await expect(page.locator("main.viewport canvas").first()).toBeVisible();
      const title = page.getByLabel("Nombre del proyecto", { exact: true });
      await title.fill("Verificación 1.0 · Proyecto modificado");
      await title.press("Tab");
      await page.getByRole("button", { name: "Guardar", exact: true }).click();
      await command("pendientes");
      await page
        .getByRole("button", { name: "Exportar cola en orden", exact: true })
        .click();
      await expect(
        page.getByText("No hay exportaciones pendientes.", { exact: true }),
      ).toBeVisible({ timeout: 600000 });
    }
    report.outputs = (await invoke("output_list")).filter(
      (o) =>
        o.projectId === report.projectId &&
        o.kind === "mp4" &&
        [report.job, report.second].some((id) => o.path.includes(id)),
    );
    expect(report.outputs).toHaveLength(2);
    const movie = report.outputs.find(
      (o) =>
        o.exportId === report.job ||
        o.id === report.job ||
        o.render?.width === 1920,
    );
    if (!movie) throw Error("Falta vídeo Full HD");
    const preview = await invoke("output_preview", { id: movie.id });
    const bytes = await (await fetch(preview)).arrayBuffer();
    await writeFile(
      "test-results/native/recorrido-1080p.mp4",
      new Uint8Array(bytes),
    );
    await invoke("preview_stop");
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
          "test-results/native/recorrido-1080p.mp4",
        ],
        { encoding: "utf8", windowsHide: true, timeout: 180000 },
      ),
    );
    const video = probe.streams.find((s) => s.codec_type === "video"),
      audio = probe.streams.find((s) => s.codec_type === "audio");
    expect(video.width).toBe(1920);
    expect(video.height).toBe(1080);
    expect(Number(video.nb_read_frames)).toBe(216);
    expect(video.r_frame_rate).toBe("24/1");
    expect(audio.codec_name).toBe("aac");
    expect(Number(probe.format.duration)).toBeCloseTo(9, 1);
    execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-i",
        "test-results/native/recorrido-1080p.mp4",
        "-f",
        "null",
        "-",
      ],
      { windowsHide: true, timeout: 180000 },
    );
    report.video = {
      width: video.width,
      height: video.height,
      frames: Number(video.nb_read_frames),
      fps: video.r_frame_rate,
      audio: audio.codec_name,
      duration: Number(probe.format.duration),
    };
    expect(movie.name).toContain("Piso");
    report.snapshotSurvivedProjectEdit = true;
    await page.keyboard.press("Escape");
    await page.screenshot({ path: "test-results/native/editor.png" });
    for (const id of report.originalProjects)
      expect((await invoke("read_project", { id })).id).toBe(id);
    if (report.failure) {
      report.automationReconnect = report.failure;
      delete report.failure;
    }
    report.pass = true;
  }
  expect(report.errors).toEqual([]);
  console.log({
    phase,
    pass: true,
    pausedFrame: report.pausedFrame,
    video: report.video,
  });
} catch (error) {
  report.failure = String(error);
  await page
    .screenshot({ path: "test-results/native/failure.png", timeout: 5000 })
    .catch(() => {});
  console.log(report.failure);
  throw error;
} finally {
  await writeFile(file, JSON.stringify(report, null, 2));
  await browser.close();
}
