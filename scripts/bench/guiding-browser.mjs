// Closed room with a recessed emitter, an L-shaped light well and indirect colour bleeding.
// Both integrators use these same scene objects, camera, light transport settings and seeds.
const blocks = [
  ["suelo", [4.8, 0.12, 5.4], [0, -0.06, 0], "#b8b4a1"],
  ["techo", [4.8, 0.12, 5.4], [0, 3.06, 0], "#f2eee3"],
  ["pared posterior", [4.8, 3, 0.12], [0, 1.5, -2.76], "#d4d0c3"],
  ["pared frontal", [4.8, 3, 0.12], [0, 1.5, 2.76], "#e0dbd0"],
  ["muro arcilla", [0.12, 3, 5.4], [-2.46, 1.5, 0], "#b45d3f"],
  ["muro verde", [0.12, 3, 5.4], [2.46, 1.5, 0], "#748f7f"],
  ["pantalla de luz", [0.16, 2.65, 2.25], [-1.07, 1.325, -1.55], "#eee7ce"],
  ["retorno", [0.74, 2.65, 0.14], [-1.36, 1.325, -0.51], "#e5e0d1"],
  ["banco", [1.45, 0.52, 0.65], [0.63, 0.26, -0.53], "#b4a280"],
  ["pilastra", [0.62, 1.08, 0.64], [1.28, 0.54, -1.8], "#d0c6b0"],
  ["emisor", [1.02, 0.04, 1.35], [-1.77, 2.83, -1.63], "#f3edc8", 14],
];
const camera = {
  position: [1.28, 1.47, 2.27],
  target: [-0.24, 1.12, -1.05],
  fov: 64,
};
const now = () => performance.now();
const windowBlocks = [
  ...blocks.filter(
    ([name]) =>
      !["muro arcilla", "pantalla de luz", "retorno", "emisor"].includes(name),
  ),
  ["antepecho", [0.12, 0.9, 5.4], [-2.46, 0.45, 0], "#b45d3f"],
  ["dintel", [0.12, 0.65, 5.4], [-2.46, 2.675, 0], "#b45d3f"],
  ["jamba posterior", [0.12, 1.45, 1.58], [-2.46, 1.625, -1.91], "#b45d3f"],
  ["jamba frontal", [0.12, 1.45, 1.58], [-2.46, 1.625, 1.91], "#b45d3f"],
];
// Radiance RGBE panorama, with a warm patch towards the window and a cool sky.
// Each scanline uses literal packets and is read through the normal HDR importer.
function windowHdr() {
  const width = 64,
    height = 32;
  const bytes = [
    ...new TextEncoder().encode(
      "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 32 +X 64\n",
    ),
  ];
  const length = Math.hypot(-0.91, 0.37, 0.18);
  for (let y = 0; y < height; y++) {
    const latitude = (0.5 - (y + 0.5) / height) * Math.PI;
    const dy = Math.sin(latitude),
      radius = Math.cos(latitude);
    const sky = 0.045 + 0.13 * Math.max(0, dy);
    const channels = [[], [], [], []];
    for (let x = 0; x < width; x++) {
      const phi = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
      const dot =
        (-0.91 * radius * Math.cos(phi) +
          0.37 * dy +
          0.18 * radius * Math.sin(phi)) /
        length;
      const bright = 5 * Math.exp(30 * (dot - 1));
      const rgb = [
        0.62 * sky + bright,
        0.82 * sky + 0.8 * bright,
        sky + 0.54 * bright,
      ];
      const exponent = Math.floor(Math.log2(Math.max(...rgb))) + 1;
      const scale = 2 ** (8 - exponent);
      for (let i = 0; i < 3; i++)
        channels[i].push(Math.min(255, Math.floor(rgb[i] * scale)));
      channels[3].push(exponent + 128);
    }
    bytes.push(2, 2, 0, width);
    for (const channel of channels) bytes.push(width, ...channel);
  }
  return Uint8Array.from(bytes);
}
function imageError(a, b) {
  const pixels = new Float64Array(a.length / 4);
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) {
    let squared = 0;
    for (let k = 0; k < 3; k++) {
      const delta = a[i + k] - b[i + k];
      squared += delta * delta;
    }
    pixels[i / 4] = Math.sqrt(squared / 3);
    sum += squared;
  }
  pixels.sort();
  return {
    rmse: Math.sqrt(sum / (3 * pixels.length)),
    p99PixelError: pixels[Math.ceil(0.99 * pixels.length) - 1],
    maxPixelError: pixels.at(-1),
  };
}
async function linearHash(data) {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
function meanLuminance(data) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4)
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  return (4 * sum) / data.length;
}
function display(data, size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d"),
    image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dst = (y * size + x) * 4,
        src = ((size - y - 1) * size + x) * 4;
      for (let k = 0; k < 3; k++) {
        const linear = Math.max(0, data[src + k]);
        const mapped = linear / (1 + linear); // One exposure and display transform for the entire comparison.
        image.data[dst + k] =
          255 *
          (mapped <= 0.0031308
            ? 12.92 * mapped
            : 1.055 * Math.pow(mapped, 1 / 2.4) - 0.055);
      }
      image.data[dst + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  return c.toDataURL("image/png");
}

export async function runStudio(root, settings, capture) {
  const qa = window.qa;
  const [{ PhotoRenderer }, { environments }] = await Promise.all([
    import(root + "packages/viewer-runtime/photo.ts"),
    import(root + "packages/document/environment.ts"),
  ]);
  if (
    typeof PhotoRenderer.prototype.refineSamples !== "function" ||
    typeof PhotoRenderer.prototype.readLinearRadiance !== "function"
  )
    throw Error(
      "Esta revisión no expone acumulación exacta y lectura de radiancia lineal.",
    );
  const windowScene = settings.scene === "window";
  const fixtureBlocks = windowScene ? windowBlocks : blocks;
  const geometry = new qa.Group();
  for (const [name, dimensions, position, color, power] of fixtureBlocks) {
    const material = new qa.MeshStandardMaterial({
      color,
      roughness: 0.88,
      metalness: 0,
    });
    if (power) {
      material.emissive.set("#fff3d4");
      material.emissiveIntensity = power;
    }
    const mesh = new qa.Mesh(new qa.BoxGeometry(...dimensions), material);
    mesh.name = name;
    mesh.position.set(...position);
    geometry.add(mesh);
  }
  geometry.updateMatrixWorld(true);
  const lighting = {
    cutaway: false,
    environment: {
      ...environments.studio,
      ambient: 0,
      sunIntensity: 0,
      sky: windowScene,
      ground: false,
      ...(windowScene ? { hdrIntensity: 0.25 } : {}),
    },
  };
  let skyTexture, hdrSha256;
  if (windowScene) {
    const { parseEnvironment, setEnvironmentTexture } = await import(
      root + "packages/scene-core/environment-texture.ts"
    );
    const hdr = windowHdr();
    hdrSha256 = await linearHash(hdr);
    skyTexture = parseEnvironment(hdr.buffer);
    setEnvironmentTexture(geometry, skyTexture);
  }
  const modes = ["off", "radiance-cache"];
  let graphics;
  const trial = async (mode, seed, kind, count) => {
    console.info("[atelier-bench] " + kind + " " + mode + " semilla " + seed);
    const signal = AbortSignal.timeout(900000);
    const start = now();
    const p = new PhotoRenderer(
      geometry,
      camera,
      {
        width: settings.size,
        height: settings.size,
        textureSize: 256,
        bounces: settings.bounces,
        guiding: mode,
        seed,
      },
      lighting,
    );
    try {
      const gl = p.renderer.getContext(),
        debug = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = gl.getParameter(
        debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER,
      );
      if (!graphics) console.info("[atelier-adapter] " + renderer);
      graphics = {
        renderer,
        vendor: gl.getParameter(debug?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR),
        version: gl.getParameter(gl.VERSION),
        kind: /swiftshader|llvmpipe|software|basic render|warp/i.test(renderer)
          ? "software"
          : debug
            ? "hardware"
            : "unknown",
      };
      if (settings.graphics !== "auto" && settings.graphics !== graphics.kind)
        throw Error("El adaptador no corresponde al solicitado: " + renderer);
      await p.prepare(signal, () => {});
      gl.finish();
      const ready = now(),
        prepareMs = ready - start;
      function readLinear() {
        const result = p.readLinearRadiance();
        if (
          result.width !== settings.size ||
          result.height !== settings.size ||
          result.data.length !== 4 * settings.size ** 2
        )
          throw Error("El tamaño del buffer lineal no coincide.");
        const data = new Float32Array(result.data);
        if (!data.every(Number.isFinite))
          throw Error("El render produjo NaN o infinito.");
        return data;
      }
      if (mode === "radiance-cache" && !p.guidingStats?.active)
        throw Error("La guía no se activó en la escena de prueba.");
      if (kind === "timed") {
        const deadline = start + settings.budgetMs;
        let last = null,
          spp = 0,
          lastComplete = 0,
          maxStepMs = 0,
          readbackMs = 0;
        while (now() < deadline && !signal.aborted) {
          const sampleStart = now();
          await p.refineSamples(1, signal);
          gl.finish();
          const readStart = now();
          let bytes = null;
          if (readStart < deadline) bytes = readLinear();
          const stop = now();
          readbackMs += stop - readStart;
          maxStepMs = Math.max(maxStepMs, stop - sampleStart);
          if (stop > deadline || !bytes) break;
          last = bytes;
          spp = p.samples;
          lastComplete = stop - start;
        }
        return {
          mode,
          seed,
          kind,
          prepareMs,
          wallMs: lastComplete || null,
          stopWallMs: now() - start,
          maxStepMs,
          readbackMs,
          spp,
          sampleMs: spp ? (lastComplete - prepareMs) / spp : null,
          bytes: last,
          guide: p.guidingStats,
        };
      }
      await p.refineSamples(count, signal, () => {});
      gl.finish();
      const done = now(),
        spp = p.samples;
      if (kind !== "timed" && Math.abs(spp - count) > 1e-5)
        throw Error("La acumulación no coincide con el SPP fijo: " + spp);
      const bytes = readLinear();
      return {
        mode,
        seed,
        kind,
        prepareMs,
        wallMs: done - start,
        sampleMs: (done - ready) / spp,
        spp,
        guide: p.guidingStats,
        bytes,
      };
    } finally {
      p.dispose();
    }
  };
  try {
    const warmup = [];
    for (const mode of modes) {
      const {
        mode: name,
        prepareMs,
        wallMs,
        guide,
      } = await trial(mode, 151, "warmup", 1);
      warmup.push({
        mode: name,
        seed: 151,
        prepareMs,
        firstSampleWallMs: wallMs,
        guide,
      });
    }
    const r1 = await trial(
      "off",
      settings.referenceSeeds[0],
      "reference",
      settings.referenceSpp,
    );
    const r2 = await trial(
      "off",
      settings.referenceSeeds[1],
      "reference",
      settings.referenceSpp,
    );
    const reference = Float32Array.from(
      r1.bytes,
      (v, i) => (v + r2.bytes[i]) * 0.5,
    );
    const mean = meanLuminance(reference);
    if (!(mean > 1e-6))
      throw Error("La escena de referencia no tiene iluminación medible.");
    const info = {
      seeds: settings.referenceSeeds,
      spp: 2 * settings.referenceSpp,
      meanLuminance: mean,
      splitRmse: imageError(r1.bytes, r2.bytes).rmse,
      sha256: await linearHash(reference),
      sourceSha256: await Promise.all([
        linearHash(r1.bytes),
        linearHash(r2.bytes),
      ]),
      wallMs: r1.wallMs + r2.wallMs,
    };
    if (!(info.splitRmse > 0))
      throw Error(
        "Las dos referencias con semillas diferentes produjeron idéntica radiancia.",
      );
    const images = capture
      ? { referencia: display(reference, settings.size) }
      : undefined;
    const trials = [],
      values = {};
    for (const [i, seed] of settings.seeds.entries()) {
      const order = i % 2 ? [...modes].reverse() : modes;
      for (const kind of ["fixed", "timed"])
        for (const mode of order) {
          const { bytes, ...record } = await trial(
            mode,
            seed,
            kind,
            settings.fixedSpp,
          );
          const error = bytes
            ? imageError(bytes, reference)
            : { rmse: null, p99PixelError: null, maxPixelError: null };
          trials.push({
            ...record,
            ...error,
            meanLuminance: bytes ? meanLuminance(bytes) : null,
          });
          for (const [key, value] of Object.entries({
            prepareMs: record.prepareMs,
            sampleMs: record.sampleMs,
            wallMs: record.wallMs,
            spp: record.spp,
            ...error,
          })) {
            if (Number.isFinite(value))
              (values[mode + "." + kind + "." + key] ??= []).push(value);
          }
          if (capture && i === 0 && kind === "fixed" && bytes)
            images[mode] = display(bytes, settings.size);
        }
    }
    const maxTrialSpp = Math.max(...trials.map((t) => t.spp));
    return {
      graphics,
      values,
      warmup,
      reference: {
        ...info,
        maxTrialSpp,
        exceedsEveryTrial: info.spp > maxTrialSpp,
      },
      trials,
      images,
      fixture: {
        name: windowScene
          ? "Estancia con ventana y cielo HDR asimétrico"
          : "Interior de luz indirecta",
        blocks: fixtureBlocks,
        camera,
        environment: lighting.environment,
        hdrSha256,
      },
    };
  } finally {
    qa.disposeSource(geometry);
    skyTexture?.dispose();
  }
}
