import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.waitForFunction(() => !!window.qa);
  const result = await page.evaluate(async () => {
    const q = window.qa,
      source = new q.Group();
    const panel = new q.Mesh(
      new q.BoxGeometry(4, 3, 0.1),
      new q.MeshStandardMaterial({ color: "#6a7771" }),
    );
    panel.name = "Espejo";
    panel.position.set(0, 1.5, -1);
    source.add(panel);
    const box = new q.Mesh(
      new q.BoxGeometry(0.6, 1.2, 0.6),
      new q.MeshStandardMaterial({ color: "#ce5a38" }),
    );
    box.name = "Pieza animada";
    box.position.set(0.8, 0.6, 1);
    source.add(box);
    const bytes = await q.exportGLB(source),
      doc = q.newProject("QA reflejos y vídeo");
    const loaded = await q.loadGLB(bytes);
    doc.nodes = q.importNodes(loaded.root, "a".repeat(64));
    doc.resources["a".repeat(64)] = {
      name: "scene.glb",
      bytes: bytes.byteLength,
    };
    const mirror = doc.nodes.find((n) => n.name === "Espejo"),
      moving = doc.nodes.find((n) => n.name === "Pieza animada");
    mirror.mirror = { enabled: true, axis: "z", reverse: false };
    moving.behavior = {
      kind: "spin",
      enabled: true,
      active: true,
      axis: "y",
      pivot: [-0.8, 0, 0],
      amount: 6,
      period: 6,
      loop: false,
    };
    doc.camera = { position: [3, 2.6, 6], target: [0, 1.2, 0], fov: 45 };
    const cache = new q.AssetCache(async () => bytes),
      built = await q.buildScene(doc, cache);
    const shot = {
      ...q.makeShot(null, "saved"),
      camera: doc.camera,
      duration: 5,
    };
    const film = new q.FilmRenderer(built, doc, [shot], 640, 400);
    await film.warm();
    const pixels = (t) => {
      film.draw(t);
      return [
        ...film.canvas.getContext("2d").getImageData(0, 0, 640, 400).data,
      ];
    };
    const first = pixels(1),
      other = pixels(3),
      again = pixels(1);
    const deterministic = first.every((v, i) => v === again[i]);
    let changed = 0;
    for (let i = 0; i < first.length; i++)
      if (Math.abs(first[i] - other[i]) > 15) changed++;
    const image = q.base64(await film.png(1));
    let runtime = 0;
    built.group.traverse((o) => {
      if (o.userData.atelierRuntime) runtime++;
    });
    const exported = await q.exportGLB(built.group),
      restored = await q.loadGLB(exported);
    let leaked = 0;
    restored.root.traverse((o) => {
      if (o.userData.atelierRuntime || o.name === "Reflejo planar") leaked++;
    });
    q.disposeSource(restored.root);
    film.dispose();
    const clipped = new q.ImageRenderer(built.group, 640, 400, false, {
      background: "auto",
      exposure: 0.9,
      ...doc.lighting,
      section: { enabled: true, axis: "y", position: 0.6, flip: false },
    });
    await clipped.warm(doc.camera);
    const clippedPNG = q.base64(await clipped.png(doc.camera));
    clipped.dispose();
    built.dispose();
    await cache.dispose();
    q.disposeSource(loaded.root);
    q.disposeSource(source);
    return { deterministic, changed, runtime, leaked, image, clippedPNG };
  });
  expect(result.deterministic).toBe(true);
  expect(result.changed).toBeGreaterThan(1000);
  expect(result.runtime).toBe(1);
  expect(result.leaked).toBe(0);
  expect(errors).toEqual([]);
  await mkdir("examples/release-0.9.5", { recursive: true });
  for (const [key, name] of [
    ["image", "reflejo-video.png"],
    ["clippedPNG", "corte.png"],
  ]) {
    await writeFile(
      "examples/release-0.9.5/" + name,
      Buffer.from(result[key], "base64"),
    );
    delete result[key];
  }
  await writeFile(
    "examples/release-0.9.5/render.json",
    JSON.stringify({ ...result, errors, pass: true }, null, 2),
  );
  console.log(result);
} finally {
  await browser.close();
}
