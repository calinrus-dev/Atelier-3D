import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.waitForFunction(() => !!window.qa);
  const png = await page.evaluate(async () => {
    const q = window.qa;
    const { doc, built } = await q.setup();
    const r = new q.ImageRenderer(built.group, 1280, 800);
    await r.warm(doc.camera);
    const bytes = await r.png(doc.camera);
    r.dispose();
    return q.base64(bytes);
  });
  await writeFile("public/demo/salon.png", Buffer.from(png, "base64"));
  await writeFile("examples/salon.png", Buffer.from(png, "base64"));
  console.log("Poster renderizado 1280×800");
} finally {
  await browser.close();
}
