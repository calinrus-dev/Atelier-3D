import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const b = await chromium.launch({ channel: "msedge", headless: true }),
  p = await b.newPage();
try {
  await p.goto("http://127.0.0.1:1420/qa.html");
  await p.waitForFunction(() => !!window.qa);
  const result = await p.evaluate(async () => {
    const q = window.qa,
      doc = await q.makeTemplate(q.roomTemplates[0]),
      cache = new q.AssetCache(q.readAsset),
      built = await q.buildScene(doc, cache),
      furniture = doc.nodes.filter((n) => n.catalogId);
    const shots = [
      { ...q.makeShot(furniture[0].id, "static"), height: 2, duration: 2 },
      { ...q.makeShot(furniture[1].id, "static"), height: 1.6, duration: 2 },
    ];
    const r = new q.FilmRenderer(built, doc, shots, 320, 180);
    await r.warm();
    const pixels = (t) => {
      r.draw(t);
      return [...r.canvas.getContext("2d").getImageData(0, 0, 320, 180).data];
    };
    const a = pixels(0),
      c = pixels(3),
      half = pixels(2 + 1 / 3);
    let maxError = 0,
      changed = 0;
    for (let i = 0; i < a.length; i++) {
      if (i % 4 === 3) continue;
      maxError = Math.max(maxError, Math.abs(half[i] - (a[i] + c[i]) / 2));
      if (Math.abs(a[i] - c[i]) > 10) changed++;
    }
    shots[1].transition = "fade";
    const fade = pixels(2 + 1 / 3),
      dark = fade.slice(0, 3);
    shots[1].transition = "cut";
    const cut = pixels(2),
      cutEquals = cut.every((v, i) => v === c[i]);
    const png = q.base64(await r.png(3));
    r.dispose();
    built.dispose();
    await cache.dispose();
    return {
      maxBlendError: maxError,
      changedChannels: changed,
      dark,
      cutEquals,
      png,
    };
  });
  expect(result.maxBlendError).toBeLessThanOrEqual(2);
  expect(result.changedChannels).toBeGreaterThan(3000);
  expect(result.dark).toEqual([16, 23, 19]);
  expect(result.cutEquals).toBe(true);
  await writeFile(
    "examples/film-product-frame.png",
    Buffer.from(result.png, "base64"),
  );
  delete result.png;
  await writeFile(
    "examples/film-render-qa.json",
    JSON.stringify({ ...result, pass: true }, null, 2),
  );
  console.log(result);
} finally {
  await b.close();
}
