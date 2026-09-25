import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import os from "node:os";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage();
const report = {
  version: "0.4.0",
  date: new Date().toISOString(),
  cpu: os.cpus()[0].model,
  memoryGB: Math.round(os.totalmem() / 1024 ** 3),
  scope:
    "Offscreen ImageRenderer at 1280×720, sequential draw + gl.finish wall time; not interactive viewport FPS",
  errors: [],
};
page.on("pageerror", (e) => report.errors.push(e.message));
try {
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.waitForFunction(() => !!window.qa);
  const result = await page.evaluate(async () => {
    const q = window.qa,
      { cache, built } = await q.setup();
    const camera = {
      position: [0, 15, 0],
      target: [0, 0, 0],
      fov: 38,
      projection: "orthographic",
      verticalSpan: 8,
    };
    const renderer = new q.ImageRenderer(built.group, 1280, 720);
    await renderer.warm(camera);
    const png = await renderer.png(camera);
    const projection = renderer.camera.isOrthographicCamera,
      span = renderer.camera.top - renderer.camera.bottom;
    const bytes = Array.from(new Uint8Array(png));
    renderer.dispose();
    built.dispose();
    await cache.dispose();
    const samples = [];
    for (const count of [1, 25]) {
      const { cache, built } = await q.setup(),
        group = new q.Group();
      for (let i = 0; i < count; i++) {
        const o = built.group.clone(true);
        o.position.set((i % 5) * 9, 0, Math.floor(i / 5) * 9);
        group.add(o);
      }
      const r = new q.ImageRenderer(group, 1280, 720),
        c = q.fitCamera(group, 1280 / 720),
        gl = r.renderer.getContext();
      let meshes = 0;
      group.traverse((o) => {
        if (o.isMesh) meshes++;
      });
      const debug = gl.getExtension("WEBGL_debug_renderer_info"),
        gpu = debug
          ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER);
      const cold = performance.now();
      await r.warm(c);
      gl.finish();
      const warmMs = performance.now() - cold;
      const times = [];
      for (let i = 0; i < 40; i++) {
        const start = performance.now();
        r.draw(q.orbitCamera(c, i / 40));
        gl.finish();
        if (i >= 5) times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      samples.push({
        rooms: count,
        meshes,
        gpu,
        warmMs,
        samples: times.length,
        medianMs: times[Math.floor(times.length * 0.5)],
        p95Ms: times[Math.floor(times.length * 0.95)],
        maxMs: times.at(-1),
        drawCalls: r.renderer.info.render.calls,
        triangles: r.renderer.info.render.triangles,
      });
      r.dispose();
      built.dispose();
      await cache.dispose();
    }
    return { projection, span, bytes, samples };
  });
  expect(result.projection).toBe(true);
  expect(result.span).toBe(8);
  expect(result.bytes.length).toBeGreaterThan(5000);
  await writeFile("examples/orthographic-0.4.png", Buffer.from(result.bytes));
  report.orthographicPng = {
    width: 1280,
    height: 720,
    bytes: result.bytes.length,
  };
  report.samples = result.samples;
  expect(report.errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.error = String(e);
  throw e;
} finally {
  await writeFile(
    "examples/navigation-render-0.4-qa.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
console.log(report);
