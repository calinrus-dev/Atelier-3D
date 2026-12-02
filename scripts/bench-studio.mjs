import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

const { values: options } = parseArgs({
  options: {
    project: { type: "string", default: "." },
    out: { type: "string" },
    baseline: { type: "string" },
    case: { type: "string", default: "studio" },
    scene: { type: "string", default: "emitter" },
    images: { type: "string" },
    "reference-spp": { type: "string", default: "1024" },
    "fixed-spp": { type: "string", default: "8" },
    "budget-ms": { type: "string", default: "3000" },
    seeds: { type: "string", default: "1729,7919,104729" },
    size: { type: "string", default: "80" },
    graphics: { type: "string", default: "auto" },
    channel: {
      type: "string",
      default: process.platform === "win32" ? "msedge" : "chromium",
    },
    samples: { type: "string", default: "24" },
    warmup: { type: "string", default: "5" },
    "photo-samples": { type: "string", default: "3" },
    "photo-warmup": { type: "string", default: "1" },
    help: { type: "boolean" },
  },
});
if (options.help) {
  console.log(
    "npm run bench:studio -- --out referencia.json [--project RUTA] [--baseline referencia.json] [--graphics auto|hardware|software] [--channel msedge|chromium] [--samples 24 --warmup 5 --photo-samples 3 --photo-warmup 1]",
  );
  console.log(
    "npm run bench:guiding -- --out guiado.json [--scene emitter|window] [--graphics hardware] [--reference-spp 1024 --fixed-spp 8 --budget-ms 3000 --seeds 1729,7919,104729 --size 80] [--images CARPETA]",
  );
  process.exit(0);
}
if (!options.out) throw Error("Indica --out con la ruta del informe JSON.");
if (!["auto", "software", "hardware"].includes(options.graphics))
  throw Error("--graphics debe ser auto, software o hardware.");
const count = (name, minimum, maximum) => {
  const value = Number(options[name]);
  if (!Number.isInteger(value) || value < minimum || value > maximum)
    throw Error("Valor inválido de --" + name);
  return value;
};
if (!["studio", "guiding"].includes(options.case))
  throw Error("--case debe ser studio o guiding.");
const guiding = options.case === "guiding";
if (
  !["emitter", "window"].includes(options.scene) ||
  (!guiding && options.scene !== "emitter")
)
  throw Error(
    "--scene se aplica al ensayo de guiado y admite emitter o window.",
  );
const seeds = options.seeds.split(",").map((s) => Number(s.trim()));
const referenceSeeds = [87315149, 53120173];
if (
  guiding &&
  (seeds.length < 2 ||
    seeds.length > 24 ||
    seeds.some(
      (s) =>
        !Number.isInteger(s) ||
        s < 1 ||
        s > 2147483647 ||
        referenceSeeds.includes(s),
    ) ||
    new Set(seeds).size !== seeds.length)
)
  throw Error(
    "El ensayo requiere entre 2 y 24 semillas distintas y ajenas a las referencias.",
  );
const settings = guiding
  ? {
      graphics: options.graphics,
      channel: options.channel,
      scene: options.scene,
      size: count("size", 64, 256),
      fixedSpp: count("fixed-spp", 1, 256),
      referenceSpp: count("reference-spp", 16, 4096),
      budgetMs: count("budget-ms", 500, 60000),
      seeds,
      referenceSeeds,
      bounces: 5,
    }
  : {
      graphics: options.graphics,
      channel: options.channel,
      samples: count("samples", 3, 500),
      warmup: count("warmup", 1, 100),
      photoSamples: count("photo-samples", 0, 30),
      photoWarmup: count("photo-warmup", 0, 10),
      raster: [640, 360],
      preview: [160, 90],
      output: [320, 180],
      grid: { columns: 5, rows: 4 },
    };
if (!guiding && !settings.photoSamples) settings.photoWarmup = 0;
if (guiding && settings.referenceSpp < settings.fixedSpp * 4)
  throw Error(
    "La referencia necesita al menos cuatro veces las muestras de cada ensayo fijo.",
  );
const imagesDir = options.images && path.resolve(options.images);
const resolvedProject = path.resolve(options.project),
  output = path.resolve(options.out),
  baselinePath = options.baseline && path.resolve(options.baseline);
if (output === baselinePath)
  throw Error(
    "La comparación necesita un archivo de salida distinto de la referencia.",
  );
const baseline =
  baselinePath && JSON.parse(await readFile(baselinePath, "utf8"));
const product = JSON.parse(
  await readFile(path.join(resolvedProject, "package.json"), "utf8"),
);
const targetRequire = createRequire(path.join(resolvedProject, "package.json"));
const dependencyVersion = async (pkg) =>
  JSON.parse(
    await readFile(
      path.join(resolvedProject, "node_modules", pkg, "package.json"),
      "utf8",
    ),
  ).version;
const jsPath = fileURLToPath(
  new URL(
    guiding ? "./bench/guiding-browser.mjs" : "./bench/studio-browser.mjs",
    import.meta.url,
  ),
);
const viewerFiles = guiding
  ? (await readdir(path.join(resolvedProject, "packages/viewer-runtime")))
      .filter((name) => /(?:^photo|guid|radiance).*\.ts$/.test(name))
      .sort()
      .map((name) => "packages/viewer-runtime/" + name)
  : [];
const provenance = guiding
  ? {
      files: Object.fromEntries(
        await Promise.all(
          [
            ...viewerFiles,
            "packages/document/environment.ts",
            "packages/scene-core/environment-texture.ts",
          ].map(async (file) => [
            file,
            createHash("sha256")
              .update(await readFile(path.join(resolvedProject, file)))
              .digest("hex"),
          ]),
        ),
      ),
      pathTracer: await dependencyVersion("three-gpu-pathtracer"),
      meshBvh: await dependencyVersion("three-mesh-bvh"),
    }
  : undefined;
const script = await readFile(jsPath, "utf8");
const harness = createHash("sha256")
  .update(script.replaceAll("\r\n", "\n"))
  .digest("hex");
const flags =
  options.graphics === "software"
    ? [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ]
    : [];
const percentile = (sorted, p) =>
  sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
const median = (sorted) =>
  (sorted[Math.floor((sorted.length - 1) / 2)] +
    sorted[Math.floor(sorted.length / 2)]) /
  2;
function summary(samples) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a, b) => a - b),
    mid = median(sorted);
  const deviations = samples
    .map((v) => Math.abs(v - mid))
    .sort((a, b) => a - b);
  return {
    count: samples.length,
    median: mid,
    p95: percentile(sorted, 0.95),
    mad: median(deviations),
    min: sorted[0],
    max: sorted.at(-1),
    samples,
  };
}
function compare(previous, report) {
  const mismatches = [];
  for (const key of [
    "format",
    "harness",
    "settings",
    "environment",
    "fixture",
  ]) {
    if (JSON.stringify(previous[key]) !== JSON.stringify(report[key]))
      mismatches.push(key);
  }
  if (previous.gpuTimer?.available !== report.gpuTimer?.available)
    mismatches.push("gpuTimer.available");
  if (mismatches.length) return { compatible: false, mismatches };
  const deltas = {};
  for (const [key, current] of Object.entries(report.metrics)) {
    const ref = previous.metrics[key];
    if (current && ref)
      deltas[key] = {
        baselineMedian: ref.median,
        currentMedian: current.median,
        delta: current.median - ref.median,
        percent:
          ref.median === 0 ? null : (current.median / ref.median - 1) * 100,
      };
  }
  return { compatible: true, baselineVersion: previous.version, deltas };
}
const originalDirectory = process.cwd();
let server, browser;
const started = Date.now();
let stage = "inicio",
  adapter;
try {
  process.chdir(resolvedProject); // Resolve the target project's Vite config and public assets.
  const { createServer } = await import(
    pathToFileURL(targetRequire.resolve("vite")).href
  );
  server = await createServer({
    configFile: path.join(resolvedProject, "vite.desktop.config.ts"),
    logLevel: "error",
    server: {
      host: "127.0.0.1",
      port: 0,
      strictPort: false,
      watch: null,
      hmr: false,
    },
  });
  await server.listen();
  browser = await chromium.launch({
    channel: options.channel,
    headless: true,
    args: flags,
  });
  const page = await browser.newPage({
    viewport: { width: 960, height: 600 },
    deviceScaleFactor: 1,
  });
  const url = "http://127.0.0.1:" + server.httpServer.address().port;
  page.on("console", (msg) => {
    const line = msg.text();
    if (line.startsWith("[atelier-bench] ")) stage = line.slice(16);
    if (line.startsWith("[atelier-adapter] ")) adapter = line.slice(18);
    if (line.startsWith("[atelier-") || msg.type() === "error")
      console.error(line.slice(0, 2000));
  });
  await page.route(url + "/__benchmark.mjs", (r) =>
    r.fulfill({ contentType: "application/javascript", body: script }),
  );
  await page.goto(url + "/qa.html");
  await page.waitForFunction(() => !!window.qa?.setup);
  const root = "/@fs/" + resolvedProject.replaceAll("\\", "/") + "/";
  const run = await page.evaluate(
    async ({ root, settings, capture }) => {
      const { runStudio } = await import("/__benchmark.mjs");
      return runStudio(root, settings, capture);
    },
    { root, settings, capture: !!imagesDir },
  );
  const metrics = Object.fromEntries(
    Object.entries(run.values).map(([name, samples]) => [
      name,
      summary(samples),
    ]),
  );
  const cpu = os.cpus();
  const environment = {
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    cpu: cpu[0]?.model,
    logicalCores: cpu.length,
    ramBytes: os.totalmem(),
    node: process.version,
    browser: browser.version(),
    headless: true,
    flags,
    three: await dependencyVersion("three"),
    vite: await dependencyVersion("vite"),
    playwright: await dependencyVersion("@playwright/test"),
    graphics: run.graphics,
  };
  const report = {
    format: 1,
    version: product.version,
    created: new Date().toISOString(),
    provenance,
    harness,
    settings,
    environment,
    fixture: run.fixture,
    raster: run.raster,
    gpuTimer: run.gpuTimer,
    metrics,
    photos: run.photos,
    warmup: run.warmup,
    reference: run.reference,
    trials: run.trials,
  };
  if (imagesDir && run.images) {
    await mkdir(imagesDir, { recursive: true });
    for (const [name, png] of Object.entries(run.images))
      await writeFile(
        path.join(imagesDir, name + ".png"),
        Buffer.from(png.split(",")[1], "base64"),
      );
  }
  if (baseline) report.comparison = compare(baseline, report);
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(
    product.version,
    run.graphics.kind,
    run.graphics.renderer,
    output,
  );
  console.table(
    Object.fromEntries(
      Object.entries(metrics).map(([key, v]) => [
        key,
        { samples: v?.count ?? 0, median: v?.median, p95: v?.p95 },
      ]),
    ),
  );
  if (run.reference?.exceedsEveryTrial === false)
    console.warn(
      "El ensayo temporal ha alcanzado las muestras de la referencia. Aumenta --reference-spp para interpretar su RMSE.",
    );
  if (report.comparison && !report.comparison.compatible) {
    console.error(
      "Referencia incompatible:",
      report.comparison.mismatches.join(", "),
    );
    process.exitCode = 2;
  }
} catch (error) {
  const diagnostic = {
    format: "atelier-benchmark-error",
    version: product.version,
    created: new Date().toISOString(),
    provenance,
    harness,
    settings,
    stage,
    renderer: adapter,
    browser: browser?.version(),
    elapsedMs: Date.now() - started,
    error: error instanceof Error ? error.message : String(error),
  };
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(diagnostic, null, 2) + "\n");
  throw error;
} finally {
  try {
    await browser?.close();
  } finally {
    await server?.close();
    process.chdir(originalDirectory);
  }
}
