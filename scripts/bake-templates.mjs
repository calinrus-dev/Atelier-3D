import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await browser.newPage();
  await p.goto("http://127.0.0.1:1420/qa.html");
  await p.waitForFunction(() => !!window.qa);
  await mkdir("public/templates", { recursive: true });
  await mkdir("public/materials", { recursive: true });
  const templates = await p.evaluate(() =>
    window.qa.roomTemplates.map((t) => t.id),
  );
  for (const id of templates) {
    if (
      process.argv.includes("--new-only") &&
      !["living-pbr", "dining-pbr", "apartment"].includes(id)
    )
      continue;
    const r = await p.evaluate(async (id) => {
      const q = window.qa,
        d = await q.makeTemplate(q.roomTemplates.find((t) => t.id === id)),
        cache = new q.AssetCache(q.readAsset),
        built = await q.buildScene(d, cache),
        renderer = new q.ImageRenderer(built.group, 480, 384, false, {
          ...d.lighting,
          background: "#647269",
          exposure: d.lighting?.exposure ?? 0.9,
        });
      try {
        await renderer.warm(d.camera);
        return {
          png: q.base64(await renderer.png(d.camera)),
          nodes: d.nodes.length,
          assets: Object.keys(d.resources).length,
        };
      } finally {
        renderer.dispose();
        built.dispose();
        await cache.dispose();
      }
    }, id);
    await writeFile(`public/templates/${id}.png`, Buffer.from(r.png, "base64"));
    console.log(id, r.nodes, r.assets);
  }
  const surfaces = process.argv.includes("--new-only")
    ? []
    : await p.evaluate(() => window.qa.surfacePresets.map((s) => s.id));
  for (const id of surfaces) {
    const png = await p.evaluate(async (id) => {
      const q = window.qa,
        p = q.surfacePresets.find((s) => s.id === id),
        mat = new q.MeshStandardMaterial({
          color: p.color,
          roughness: p.roughness,
        });
      q.applySurface(mat, id, { tileSize: 1 });
      const root = new q.Group();
      root.add(new q.Mesh(new q.BoxGeometry(1, 0.035, 1), mat));
      const camera = { position: [0.9, 1.45, 1.1], target: [0, 0, 0], fov: 38 };
      const renderer = new q.ImageRenderer(root, 160, 160, false, {
        background: "#9b9e97",
        exposure: 0.9,
      });
      try {
        await renderer.warm(camera);
        return q.base64(await renderer.png(camera));
      } finally {
        renderer.dispose();
        q.disposeSource(root);
      }
    }, id);
    await writeFile(`public/materials/${id}.png`, Buffer.from(png, "base64"));
  }
} finally {
  await browser.close();
}
