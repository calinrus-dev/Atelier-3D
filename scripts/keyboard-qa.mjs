import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
const version = JSON.parse(await readFile("package.json", "utf8")).version;
const native = process.argv.includes("--native"),
  expect = baseExpect.configure({ timeout: 30000 });
const b = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9224")
  : await chromium.launch({ channel: "msedge", headless: true });
const p = native
  ? b.contexts()[0].pages()[0]
  : await b.newPage({ viewport: { width: 1440, height: 960 } });
const title = "QA Teclado " + Date.now(),
  report = {
    version,
    native,
    date: new Date().toISOString(),
    errors: [],
  };
p.on("pageerror", (e) => report.errors.push(e.message));
p.setDefaultTimeout(30000);
const viewport = p.locator(".scene-viewport"),
  focus = () => viewport.focus(),
  wait = () => p.waitForTimeout(350);
const delta = (a, b) =>
  Math.max(
    ...[...a.position, ...a.target].map((v, i) =>
      Math.abs(v - [...b.position, ...b.target][i]),
    ),
  );
const distance = (c) =>
  Math.hypot(...c.position.map((v, i) => v - c.target[i]));
const save = async () => {
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  return p.evaluate(
    async ({ native, title }) => {
      if (native) {
        const list = await window.__TAURI_INTERNALS__.invoke("recent_projects");
        return window.__TAURI_INTERNALS__.invoke("read_project", {
          id: list.find((x) => x.name === title).id,
        });
      }
      const list = JSON.parse(localStorage.getItem("atelier-recents"));
      return JSON.parse(
        localStorage.getItem(
          "atelier-project-" + list.find((x) => x.name === title).id,
        ),
      );
    },
    { native, title },
  );
};
const hold = async (key, ms, repeat = false) => {
  await focus();
  await p.keyboard.down(key);
  if (repeat) {
    for (let i = 0; i < 20; i++)
      await viewport.dispatchEvent("keydown", { key, code: key, repeat: true });
  }
  await p.waitForTimeout(ms);
  await p.keyboard.up(key);
};
let original;
try {
  if (!native) await p.goto("http://127.0.0.1:1420");
  original = await p.evaluate(() => localStorage.getItem("atelier-navigation"));
  if (await p.locator(".editor").count())
    await p.locator(".brand.compact").click();
  await p.getByRole("button", { name: "Plantillas", exact: true }).click();
  await p.getByRole("button", { name: /Salón Serena/ }).click();
  await p
    .getByRole("button", { name: "Confirmar importación", exact: true })
    .click();
  await p
    .locator(".tree-node")
    .filter({ hasText: "Sofá Lino" })
    .first()
    .click();
  await p.locator(".project-title input").fill(title);
  await wait();
  await focus();
  await p.keyboard.press("1");
  await wait();
  const base = await save();
  report.projectId = base.id;
  // UI arrows must retain their own meaning, never moving the camera.
  await p.getByRole("tab", { name: "Edición", exact: true }).focus();
  await p.keyboard.press("ArrowRight");
  await expect(
    p.getByRole("tab", { name: "Estancia", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await p.getByRole("button", { name: "Guardar", exact: true }).focus();
  await p.keyboard.press("ArrowLeft");
  const xField = p.getByLabel("Posición X", { exact: true });
  await xField.focus();
  await p.keyboard.press("ArrowRight");
  expect(delta((await save()).camera, base.camera)).toBeLessThan(0.000001);
  report.uiFocusDoesNotMoveCamera = true;
  // A hold moves more than a tap and stops immediately on release.
  await focus();
  await p.keyboard.press("ArrowRight");
  const tap = await save();
  const tapDx = tap.camera.position[0] - base.camera.position[0];
  expect(tapDx).toBeGreaterThan(0);
  await hold("ArrowRight", 450);
  const held = await save(),
    dx = held.camera.position[0] - tap.camera.position[0];
  expect(dx).toBeGreaterThan(tapDx * 3);
  expect(distance(held.camera)).toBeCloseTo(distance(base.camera), 5);
  expect(held.camera.target[0] - tap.camera.target[0]).toBeCloseTo(dx, 5);
  await wait();
  expect(delta((await save()).camera, held.camera)).toBeLessThan(0.000001);
  report.continuousPanAndRelease = true;
  await hold("ArrowRight", 450, true);
  const repeated = await save(),
    repeatedDx = repeated.camera.position[0] - held.camera.position[0];
  expect(repeatedDx / dx).toBeGreaterThan(0.7);
  expect(repeatedDx / dx).toBeLessThan(1.4);
  report.repeatRatio = repeatedDx / dx;
  await focus();
  await p.keyboard.down("Shift");
  await p.keyboard.down("ArrowRight");
  await p.waitForTimeout(260);
  await p.keyboard.up("ArrowRight");
  await p.keyboard.up("Shift");
  const rotated = await save();
  expect(rotated.camera.position[0]).toBeGreaterThan(
    repeated.camera.position[0],
  );
  expect(rotated.camera.target).toEqual(repeated.camera.target);
  expect(distance(rotated.camera)).toBeCloseTo(distance(base.camera), 5);
  await focus();
  await p.keyboard.down("Shift");
  await p.keyboard.down("ArrowUp");
  await p.waitForTimeout(180);
  await p.keyboard.up("ArrowUp");
  await p.keyboard.up("Shift");
  const up = await save();
  expect(up.camera.position[1]).toBeGreaterThan(rotated.camera.position[1]);
  report.orbitDirections = true;
  // Blur/inputs cancel held motion, including stale OS repeat events.
  await focus();
  await p.keyboard.down("ArrowLeft");
  await p.waitForTimeout(100);
  await xField.focus();
  const interrupted = await save();
  await wait();
  expect(delta((await save()).camera, interrupted.camera)).toBeLessThan(
    0.000001,
  );
  await p.keyboard.up("ArrowLeft");
  await focus();
  await p.keyboard.down("ArrowLeft");
  await p.waitForTimeout(100);
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  const blurred = await save();
  await focus();
  await viewport.dispatchEvent("keydown", {
    key: "ArrowLeft",
    code: "ArrowLeft",
    repeat: true,
  });
  await wait();
  await p.keyboard.up("ArrowLeft");
  expect(delta((await save()).camera, blurred.camera)).toBeLessThan(0.000001);
  report.focusLossStopsMotion = true;
  // The keyboard never transforms the selection without the explicit modifier.
  expect((await save()).nodes.map((n) => n.matrix)).toEqual(
    base.nodes.map((n) => n.matrix),
  );
  await focus();
  await p.keyboard.press("1");
  await wait();
  const beforeNudge = await save();
  await focus();
  await p.keyboard.press("Alt+ArrowRight");
  const nudged = await save();
  const id = base.nodes.find((n) => n.name === "Sofá Lino").id;
  expect(
    nudged.nodes.find((n) => n.id === id).matrix[12] -
      beforeNudge.nodes.find((n) => n.id === id).matrix[12],
  ).toBeCloseTo(0.1, 5);
  expect(delta(nudged.camera, beforeNudge.camera)).toBeLessThan(0.000001);
  report.pieceAndCameraSeparated = true;
  await focus();
  await p.keyboard.press("7");
  await wait();
  const plan = await save();
  await hold("ArrowUp", 200);
  const planMoved = await save();
  expect(planMoved.camera.projection).toBe("orthographic");
  expect(planMoved.camera.target[2]).toBeLessThan(plan.camera.target[2]);
  expect(planMoved.camera.verticalSpan).toBeCloseTo(
    plan.camera.verticalSpan,
    8,
  );
  report.planKeyboard = true;
  await focus();
  await p.keyboard.press("3");
  await wait();
  await p.getByRole("button", { name: "Recorrer", exact: true }).click();
  await wait();
  const walk = await save();
  await hold("ArrowUp", 180);
  const walked = await save();
  expect(walked.camera.position[2]).toBeLessThan(walk.camera.position[2]);
  expect(walked.camera.position[1]).toBeCloseTo(walk.camera.position[1], 5);
  await focus();
  await p.keyboard.down("w");
  await p.waitForTimeout(100);
  await p.getByLabel("Altura de ojos").focus();
  const walkPaused = await save();
  await wait();
  expect(delta((await save()).camera, walkPaused.camera)).toBeLessThan(
    0.000001,
  );
  await p.keyboard.up("w");
  report.walkFocusAndArrows = true;
  await focus();
  await p.keyboard.press("Escape");
  await wait();
  await p.screenshot({
    path: `examples/keyboard-${native ? "native" : "web"}-0.4.1.png`,
  });
  expect(report.errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.error = String(e);
  await p.screenshot({
    path: `examples/keyboard-${native ? "native" : "web"}-failure.png`,
  });
  throw e;
} finally {
  if (native && original !== undefined)
    await p.evaluate(
      (v) =>
        v === null
          ? localStorage.removeItem("atelier-navigation")
          : localStorage.setItem("atelier-navigation", v),
      original,
    );
  await writeFile(
    `examples/keyboard-${native ? "native" : "web"}-${version}-qa.json`,
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
console.log(report);
