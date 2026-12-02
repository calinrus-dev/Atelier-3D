// Loaded by the benchmark runner in an isolated browser profile, never by the editor.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const time = () => performance.now();
function check(test, message) {
  if (!test) throw Error(message);
}

async function timeGpu(gl, extension, draw) {
  const query = extension && gl.createQuery();
  try {
    if (query) gl.beginQuery(extension.TIME_ELAPSED_EXT, query);
    const start = time();
    draw();
    const cpu = time() - start;
    if (query) gl.endQuery(extension.TIME_ELAPSED_EXT);
    gl.finish(); // Drain each identical workload outside the measured CPU submission.
    if (!query) return { cpu, gpu: null };
    const deadline = time() + 3000;
    while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      if (gl.getParameter(extension.GPU_DISJOINT_EXT) || time() > deadline)
        return { cpu, gpu: null };
      await wait(1);
    }
    return {
      cpu,
      gpu: gl.getParameter(extension.GPU_DISJOINT_EXT)
        ? null
        : gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6,
    };
  } finally {
    if (query) gl.deleteQuery(query);
  }
}

function adapter(gl) {
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = ext
    ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
  return {
    renderer,
    vendor: ext
      ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)
      : gl.getParameter(gl.VENDOR),
    version: gl.getParameter(gl.VERSION),
    kind: /swiftshader|llvmpipe|software|basic render|warp/i.test(renderer)
      ? "software"
      : ext
        ? "hardware"
        : "unknown",
  };
}

async function photoTrial(PhotoRenderer, scene, config) {
  const signal = AbortSignal.timeout(180000);
  let photo;
  let preparations = 0;
  const open = async (width, height) => {
    photo = new PhotoRenderer(
      scene.built.group,
      scene.doc.camera,
      { width, height, bounces: 2, textureSize: 256 },
      scene.doc.lighting,
    );
    await photo.prepare(signal, () => {});
    preparations++;
  };
  const refine = () => photo.refine(0.1, signal, () => {});
  try {
    const start = time();
    await open(...config.preview);
    await refine();
    const first = time() - start;
    const resize = time();
    if (typeof photo.setResolution === "function")
      await photo.setResolution(...config.output);
    else {
      photo.dispose();
      await open(...config.output);
    }
    const ready = time() - resize;
    await refine();
    const bytes = await photo.png();
    const elapsed = time() - resize;
    const bitmap = await createImageBitmap(
      new Blob([bytes], { type: "image/png" }),
    );
    try {
      check(
        bitmap.width === config.output[0] && bitmap.height === config.output[1],
        "La foto no tiene la resolución esperada.",
      );
      const canvas = document.createElement("canvas");
      canvas.width = 32;
      canvas.height = 18;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0, 32, 18);
      const data = ctx.getImageData(0, 0, 32, 18).data;
      const colors = new Set();
      for (let i = 0; i < data.length; i += 4)
        colors.add((data[i] << 16) + (data[i + 1] << 8) + data[i + 2]);
      check(
        colors.size > 4 && photo.samples >= 1,
        "La foto está vacía o incompleta.",
      );
      return {
        first,
        ready,
        elapsed,
        preparations:
          typeof photo.preparationCount === "number"
            ? photo.preparationCount
            : preparations,
        samples: photo.samples,
        colors: colors.size,
        bytes: bytes.byteLength,
      };
    } finally {
      bitmap.close();
    }
  } finally {
    photo?.dispose();
  }
}

export async function runStudio(root, settings) {
  const qa = window.qa;
  const [
    { defaultRoom, identity },
    { buildArchitecture },
    { PhotoRenderer },
    { applyWallOpening },
  ] = await Promise.all([
    import(root + "packages/document/index.ts"),
    import(root + "packages/document/architecture-model.ts"),
    import(root + "packages/viewer-runtime/photo.ts"),
    import(root + "packages/scene-core/wall-openings.ts"),
  ]);
  const scene = await qa.setup();
  const binaryHash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", scene.buffer)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  const cad = qa.newProject("Planta de referencia");
  const { columns, rows } = settings.grid;
  for (let z = 0; z < rows; z++)
    for (let x = 0; x < columns; x++) {
      const matrix = identity();
      matrix[12] = x * (defaultRoom.width + defaultRoom.thickness);
      matrix[14] = z * (defaultRoom.depth + defaultRoom.thickness);
      cad.nodes.push({
        id: "room-" + z + "-" + x,
        parentId: null,
        name: "Estancia " + (1 + z * columns + x),
        matrix,
        asset: "0".repeat(64),
        path: "",
        visible: true,
        locked: false,
        published: true,
        materials: {},
        roomConfig: structuredClone(defaultRoom),
      });
    }
  const values = {
    cadPlanMs: [],
    cadDoorEditMs: [],
    sceneBuildMs: [],
    rasterSubmitMs: [],
    rasterGpuMs: [],
    photoPreviewWallMs: [],
    photoResizeReadyWallMs: [],
    photoResizeToPngWallMs: [],
    photoPreparations: [],
  };
  let image;
  try {
    image = new qa.ImageRenderer(scene.built.group, ...settings.raster);
    const gl = image.renderer.getContext(),
      graphics = adapter(gl);
    if (settings.graphics !== "auto")
      check(
        graphics.kind === settings.graphics,
        "El adaptador no corresponde al modo solicitado: " + graphics.renderer,
      );
    const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    await image.warm(scene.doc.camera);
    let wallCount = 0,
      stats;
    for (let i = 0; i < settings.warmup + settings.samples; i++) {
      const start = time();
      const geometry = buildArchitecture(cad);
      const cadMs = time() - start;
      wallCount = geometry.walls.length;
      check(wallCount > 0, "La planta de referencia no tiene muros.");
      const draft = structuredClone(cad);
      const editStart = time();
      const door = applyWallOpening(draft, "room-0-0", {
        action: "insert",
        kind: "door",
        wall: "east",
        offset: 1,
        width: 1,
      });
      const editMs = time() - editStart;
      check(
        draft.nodes.some((n) =>
          n.roomConfig?.openings?.some((o) => o.id === door),
        ),
        "No se aplicó la edición de la puerta.",
      );
      const buildStart = time();
      const built = await qa.buildScene(scene.doc, scene.cache);
      const buildMs = time() - buildStart;
      check(
        built.map.size === scene.built.map.size,
        "La reconstrucción perdió nodos.",
      );
      built.dispose();
      const frame = await timeGpu(gl, timer, () =>
        image.draw(scene.doc.camera),
      );
      stats = {
        calls: image.renderer.info.render.calls,
        triangles: image.renderer.info.render.triangles,
      };
      check(
        stats.calls > 0 && stats.triangles > 0,
        "Render raster sin geometría.",
      );
      if (i >= settings.warmup) {
        values.cadPlanMs.push(cadMs);
        values.cadDoorEditMs.push(editMs);
        values.sceneBuildMs.push(buildMs);
        values.rasterSubmitMs.push(frame.cpu);
        if (frame.gpu !== null) values.rasterGpuMs.push(frame.gpu);
      }
    }
    const photos = [];
    for (let i = 0; i < settings.photoWarmup + settings.photoSamples; i++) {
      const sample = await photoTrial(PhotoRenderer, scene, settings);
      if (i < settings.photoWarmup) continue;
      photos.push(sample);
      values.photoPreviewWallMs.push(sample.first);
      values.photoResizeReadyWallMs.push(sample.ready);
      values.photoResizeToPngWallMs.push(sample.elapsed);
      values.photoPreparations.push(sample.preparations);
    }
    return {
      graphics,
      values,
      photos,
      raster: stats,
      gpuTimer: {
        available: !!timer,
        valid: values.rasterGpuMs.length,
        attempted: settings.samples,
      },
      fixture: {
        asset: "demo/salon.glb",
        sha256: binaryHash,
        nodes: scene.doc.nodes.length,
        rooms: cad.nodes.length,
        walls: wallCount,
      },
    };
  } finally {
    image?.dispose();
    scene.built.dispose();
    await scene.cache.dispose();
  }
}
