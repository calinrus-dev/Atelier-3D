import { chromium } from "@playwright/test";
const browser = await chromium.connectOverCDP("http://127.0.0.1:9223");
for (const context of browser.contexts())
  for (const page of context.pages()) {
    console.log(page.url());
    console.log((await page.locator("body").innerText()).slice(0, 4000));
    await page.screenshot({ path: "examples/native-home.png" });
  }
await browser.close();
