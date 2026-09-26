import { chromium, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const manifest = JSON.parse(
  await readFile("public/catalog/manifest.json", "utf8"),
);
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await browser.newPage();
  await p.goto("http://127.0.0.1:1420/qa.html");
  await p.waitForFunction(() => !!window.qa);
  for (const item of manifest.items) {
    if (process.argv.includes("--new-only") && item.baked) continue;
    const result = await p.evaluate(async (item) => {
      const q = window.qa;
      const bytes = await (await fetch("/catalog/" + item.file)).arrayBuffer();
      const source = await q.loadGLB(bytes);
      const root = new q.Group();
      root.name = item.name;
      root.add(source.root);
      const b = new q.Box3().setFromObject(root),
        size = b.getSize(new q.Vector3());
      if (item.scaleBasis === "reference" && !item.baked) {
        source.root.scale.set(
          ...item.dimensions.map((v, i) => v / size.getComponent(i)),
        );
        source.root.updateMatrixWorld(true);
      }
      const bounds = new q.Box3().setFromObject(root),
        center = bounds.getCenter(new q.Vector3());
      source.root.position.x -= center.x;
      source.root.position.z -= center.z;
      source.root.position.y -= bounds.min.y;
      root.updateMatrixWorld(true);
      root.userData.credits = item.credits;
      const dims = new q.Box3()
        .setFromObject(root)
        .getSize(new q.Vector3())
        .toArray();
      const camera = q.fitCamera(root, 1.25),
        renderer = new q.ImageRenderer(root, 320, 256, false, {
          background:
            item.id === "sheenwoodleathersofa" ? "#949e98" : "#535f5b",
          exposure: 0.9,
        });
      let png;
      try {
        await renderer.warm(camera);
        png = await renderer.png(camera);
      } finally {
        renderer.dispose();
      }
      const packed = await q.exportGLB(root);
      q.disposeSource(root);
      return { dimensions: dims, model: q.base64(packed), png: q.base64(png) };
    }, item);
    const model = Buffer.from(result.model, "base64");
    expect(model.subarray(0, 4).toString()).toBe("glTF");
    await writeFile("public/catalog/" + item.file, model);
    await writeFile(
      "public/catalog/" + item.thumbnail,
      Buffer.from(result.png, "base64"),
    );
    item.dimensions = result.dimensions.map((v) => +v.toFixed(4));
    item.sha256 = createHash("sha256").update(model).digest("hex");
    item.bytes = model.length;
    item.baked = true;
    console.log(item.name, item.dimensions, model.length);
  }
  await writeFile(
    "public/catalog/manifest.json",
    JSON.stringify(manifest, null, 2),
  );
} finally {
  await browser.close();
}
