import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { validateBytes } from "gltf-validator";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.waitForFunction(() => !!window.qa);
  const result = await page.evaluate(async () => {
    const q = window.qa,
      { doc, cache, built } = await q.setup();
    const floor = doc.nodes.find((n) => n.name === "Suelo");
    floor.materials = {
      0: { surface: "oak", color: "#a88861", roughness: 0.65 },
    };
    doc.lighting = { background: "auto", exposure: 0.9 };
    const exported = await q.publication(doc, cache);
    const loaded = await q.loadGLB(exported.bytes);
    let material;
    loaded.root.traverse((o) => {
      if (o.name === "Suelo") material = o.material;
    });
    const summary = {
      colorMap: !!material.map,
      normalMap: !!material.normalMap,
      colorSize: material.map?.image.width,
      normalSize: material.normalMap?.image.width,
      normalScale: material.normalScale.toArray(),
      lighting: exported.manifest.scene.lighting,
    };
    built.dispose();
    await cache.dispose();
    return { summary, bytes: q.base64(exported.bytes) };
  });
  expect(result.summary.colorMap).toBe(true);
  expect(result.summary.normalMap).toBe(true);
  expect(result.summary.colorSize).toBe(256);
  expect(result.summary.normalScale.map(Math.abs)).toEqual([0.5, 0.5]);
  const bytes = Buffer.from(result.bytes, "base64");
  const validation = await validateBytes(bytes, { uri: "texturas.glb" });
  expect(validation.issues.numErrors).toBe(0);
  await writeFile("examples/texturas.glb", bytes);
  await writeFile(
    "examples/materials-qa.json",
    JSON.stringify(
      { ...result.summary, validation: validation.issues },
      null,
      2,
    ),
  );
  console.log(result.summary, validation.issues.numErrors + " errores GLB");
} finally {
  await browser.close();
}
