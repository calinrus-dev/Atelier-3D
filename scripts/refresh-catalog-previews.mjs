import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
const items = JSON.parse(
    await readFile("public/catalog/manifest.json", "utf8"),
  ).items,
  b = await chromium.launch({ channel: "msedge", headless: true }),
  p = await b.newPage();
try {
  await p.goto("http://127.0.0.1:1420/qa.html");
  await p.waitForFunction(() => !!window.qa);
  for (const item of items) {
    const png = await p.evaluate(async (item) => {
      const q = window.qa,
        loaded = await q.loadGLB(
          await (await fetch("/catalog/" + item.file)).arrayBuffer(),
        ),
        camera = q.fitCamera(loaded.root, 1.25),
        r = new q.ImageRenderer(loaded.root, 400, 320, false, {
          background:
            item.id === "sheenwoodleathersofa" ? "#949e98" : "#535f5b",
          exposure: 0.9,
        });
      try {
        await r.warm(camera);
        return q.base64(await r.png(camera));
      } finally {
        r.dispose();
        q.disposeSource(loaded.root);
      }
    }, item);
    await writeFile(
      "public/catalog/" + item.thumbnail,
      Buffer.from(png, "base64"),
    );
  }
  console.log(items.length + " miniaturas con contraste, GLB sin modificar");
} finally {
  await b.close();
}
