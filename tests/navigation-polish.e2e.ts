import { test, expect } from "@playwright/test";
test("controller works from the walk toolbar, pauses for fields and resumes without a canvas click", async ({
  page,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const state = window as unknown as { testPadAxes: number[] };
    state.testPadAxes = [0, 0, 0, 0];
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [
        {
          id: "Acceptance controller",
          index: 0,
          connected: true,
          mapping: "standard",
          axes: state.testPadAxes,
          buttons: Array.from({ length: 17 }, () => ({
            pressed: false,
            value: 0,
            touched: false,
          })),
        },
      ],
    });
  });
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.waitForFunction("!!window.qa");
  await page.evaluate("window.qa.navigationPreview()");
  await page.getByRole("button", { name: "Recorrer", exact: true }).click();
  const button = page.getByRole("button", { name: "Recorrer", exact: true });
  await button.focus();
  await expect
    .poll(() => page.locator("body").getAttribute("data-camera"))
    .toBeTruthy();
  await page.waitForTimeout(250);
  const camera = () => page.locator("body").getAttribute("data-camera");
  const frames = () =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  // A software GPU can spend seconds compiling the first frame. Keep the
  // virtual stick neutral until the polling loop has actually run.
  await frames();
  const before = await camera();
  await page.evaluate("window.testPadAxes = [0, 0, 1, 0]");
  await expect.poll(camera, { timeout: 30000 }).not.toBe(before);
  await page.evaluate(() => {
    const field = document.createElement("input");
    field.id = "navigation-field";
    document.body.append(field);
    field.focus();
  });
  await page.waitForTimeout(400);
  const paused = await camera();
  await page.waitForTimeout(400);
  expect(await camera()).toBe(paused);
  await button.focus();
  await page.evaluate("window.testPadAxes = [0, 0, 0, 0]");
  await frames();
  await page.evaluate("window.testPadAxes = [0, 0, -1, 0]");
  await expect.poll(camera, { timeout: 30000 }).not.toBe(paused);
  expect(errors).toEqual([]);
});
