import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
const version = JSON.parse(await readFile("package.json", "utf8")).version;
const reportTag = version === "0.4.0" ? "0.4" : version;
const native = process.argv.includes("--native"),
  expect = baseExpect.configure({ timeout: 30000 });
const browser = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9224")
  : await chromium.launch({ channel: "msedge", headless: true });
const page = native
  ? browser.contexts()[0].pages()[0]
  : await browser.newPage({
      viewport: { width: 1440, height: 960 },
      ...(process.argv.includes("--record")
        ? {
            recordVideo: {
              dir: "examples/navigation-recordings",
              size: { width: 1440, height: 960 },
            },
          }
        : {}),
    });
const recording = page.video();
const hb = await chromium.launch({ channel: "msedge", headless: true }),
  helper = await hb.newPage();
const report = {
  version,
  native,
  date: new Date().toISOString(),
  errors: [],
};
page.on("pageerror", (e) => report.errors.push(e.message));
page.setDefaultTimeout(30000);
const wait = () => page.waitForTimeout(300);
let original;
const title = `QA Navegación ${Date.now()}`;
const settings = async (fn) => {
  await page
    .getByRole("button", { name: "Configuración", exact: true })
    .click();
  await fn();
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
};
const save = async () => {
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  return page.evaluate(
    async ({ native, title }) => {
      if (native) {
        const list = await window.__TAURI_INTERNALS__.invoke("recent_projects");
        const item = list.find((i) => i.name === title);
        return window.__TAURI_INTERNALS__.invoke("read_project", {
          id: item.id,
        });
      }
      return JSON.parse(
        localStorage.getItem(
          "atelier-project-" +
            JSON.parse(localStorage.getItem("atelier-recents")).find(
              (i) => i.name === title,
            ).id,
        ),
      );
    },
    { native, title },
  );
};
const focus = () => page.locator(".scene-viewport").focus();
const tree = (name) =>
  page.locator(".tree-node").filter({ hasText: name }).first();
const delta = (a, b) =>
  Math.max(
    ...[...a.position, ...a.target].map((v, i) =>
      Math.abs(v - [...b.position, ...b.target][i]),
    ),
  );
const matrices = (d) =>
  Object.fromEntries(d.nodes.map((n) => [n.id, n.matrix]));
const point = async (d, name, body = false) => {
  const box = await page.locator(".scene-viewport canvas").boundingBox();
  return helper.evaluate(
    async ({ d, name, box, body }) => {
      const q = window.qa,
        buf = await (await fetch("/demo/salon.glb")).arrayBuffer();
      const cache = new q.AssetCache(async () => buf),
        built = await q.buildScene(d, cache);
      const o = built.map.get(d.nodes.find((n) => n.name === name).id),
        bounds = new q.Box3().setFromObject(o),
        p = bounds.getCenter(new q.Vector3()),
        size = bounds.getSize(new q.Vector3());
      if (body) {
        p.x -= size.x * 0.28;
        p.y += size.y * 0.15;
      }
      const c = new q.PerspectiveCamera(
        d.camera.fov,
        box.width / box.height,
        0.02,
        1000,
      );
      c.position.set(...d.camera.position);
      c.lookAt(...d.camera.target);
      c.updateMatrixWorld(true);
      p.project(c);
      built.dispose();
      await cache.dispose();
      return {
        x: box.x + ((p.x + 1) * box.width) / 2,
        y: box.y + ((1 - p.y) * box.height) / 2,
      };
    },
    { d, name, box, body },
  );
};
try {
  if (!native) await page.goto("http://127.0.0.1:1420");
  original = await page.evaluate(() =>
    Object.fromEntries(
      ["atelier-navigation", "atelier-snap", "atelier-eye-height"].map((k) => [
        k,
        localStorage.getItem(k),
      ]),
    ),
  );
  if (await page.locator(".editor").count())
    await page.locator(".brand.compact").click();
  await page.getByRole("button", { name: "Plantillas", exact: true }).click();
  await page.getByRole("button", { name: /Salón Serena/ }).click();
  await page
    .getByRole("button", { name: "Confirmar importación", exact: true })
    .click();
  await tree("Sofá Lino").waitFor();
  await page.locator(".project-title input").fill(title);
  await settings(async () => {
    await page.getByLabel("Al seleccionar en el gestor").selectOption("frame");
    await page.getByLabel("Mostrar todos los ejes de transformación").uncheck();
  });
  await helper.goto("http://127.0.0.1:1420/qa.html");
  await helper.waitForFunction(() => !!window.qa);
  await expect(page.locator(".scene-viewport canvas")).toHaveAttribute(
    "data-scene-builds",
    /\d+/,
  );
  await wait();
  const initial = await save();
  report.projectId = initial.id;
  await tree("Sofá Lino").click();
  await wait();
  const framed = await save();
  expect(delta(framed.camera, initial.camera)).toBeGreaterThan(0.1);
  report.treeFramesSelection = true;
  await tree("Salón Serena").click();
  await wait();
  const roomFramed = await save();
  expect(delta(roomFramed.camera, framed.camera)).toBeGreaterThan(0.1);
  await expect(tree("Salón Serena")).toHaveAttribute("aria-pressed", "true");
  report.treeFramesRoom = true;
  await tree("Sofá Lino").click();
  await wait();
  await settings(async () => {
    await page.getByLabel("Al seleccionar en el gestor").selectOption("keep");
    await page.getByLabel("Dispositivo de navegación").selectOption("mouse");
  });
  await tree("Mesa Arco").click();
  await wait();
  expect(delta((await save()).camera, framed.camera)).toBeLessThan(0.00001);
  await focus();
  await page.keyboard.press("0");
  await wait();
  await focus();
  await page.keyboard.press("q");
  const before = await save(),
    builds = await page.locator("canvas").getAttribute("data-scene-builds");
  let p = await point(before, "Sofá Lino", true);
  for (let i = 0; i < 100; i++) {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 1, p.y + 1);
    await page.mouse.up();
  }
  const clicks = await save();
  expect(delta(clicks.camera, before.camera)).toBeLessThan(0.00001);
  expect(matrices(clicks)).toEqual(matrices(before));
  await expect(tree("Sofá Lino")).toHaveAttribute("aria-pressed", "true");
  report.hundredClicksStable = true;
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-scene-builds",
    builds,
  );
  await focus();
  await page.keyboard.press("m");
  p = await point(clicks, "Sofá Lino", true);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 50, p.y + 8, { steps: 12 });
  await page.mouse.up();
  await wait();
  const moved = await save(),
    sofa = before.nodes.find((n) => n.name === "Sofá Lino");
  expect(moved.nodes.find((n) => n.id === sofa.id).matrix).not.toEqual(
    sofa.matrix,
  );
  expect(delta(moved.camera, clicks.camera)).toBeLessThan(0.00001);
  report.directBodyDrag = true;
  await focus();
  await page.keyboard.press("Control+z");
  await wait();
  expect(matrices(await save())).toEqual(matrices(before));
  report.singleUndo = true;
  await tree("Sofá Lino").click();
  p = await point(await save(), "Sofá Lino", true);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 40, p.y, { steps: 10 });
  await page.keyboard.press("Escape");
  await page.mouse.move(p.x + 65, p.y, { steps: 5 });
  await page.mouse.up();
  await wait();
  expect(matrices(await save())).toEqual(matrices(before));
  report.cancelExact = true;
  const b = await page.locator("canvas").boundingBox();
  await page.mouse.move(b.x + b.width * 0.65, b.y + b.height * 0.3);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(b.x + b.width * 0.65 + 70, b.y + b.height * 0.3 + 20, {
    steps: 12,
  });
  await page.mouse.up({ button: "middle" });
  await wait();
  const orbited = await save();
  expect(delta(orbited.camera, before.camera)).toBeGreaterThan(0.01);
  expect(matrices(orbited)).toEqual(matrices(before));
  await expect(tree("Sofá Lino")).toHaveAttribute("aria-pressed", "true");
  report.orbitPreservesSelection = true;
  await page.mouse.move(b.x + 50, b.y + 50);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(b.x + 130, b.y + 50, { steps: 5 });
  await page.mouse.move(b.x + 50, b.y + 50, { steps: 5 });
  await page.mouse.up({ button: "right" });
  await expect(page.locator(".context-menu")).toHaveCount(0);
  report.rightDragReturnNoMenu = true;
  await settings(async () => {
    await page.getByLabel("Dispositivo de navegación").selectOption("touchpad");
  });
  const tpBefore = await save();
  const dist = (c) => Math.hypot(...c.position.map((v, i) => v - c.target[i]));
  await page.locator("canvas").dispatchEvent("wheel", {
    deltaX: 30,
    deltaY: 10,
    clientX: b.x + b.width / 2,
    clientY: b.y + b.height / 2,
  });
  await page.locator("canvas").dispatchEvent("wheel", {
    deltaX: 10,
    deltaY: 30,
    clientX: b.x + b.width / 2,
    clientY: b.y + b.height / 2,
  });
  await wait();
  const tpAfter = await save();
  expect(dist(tpAfter.camera)).toBeCloseTo(dist(tpBefore.camera), 5);
  expect(delta(tpAfter.camera, tpBefore.camera)).toBeGreaterThan(0.01);
  await page.locator("canvas").dispatchEvent("wheel", {
    deltaY: -40,
    ctrlKey: true,
    clientX: b.x + b.width / 2,
    clientY: b.y + b.height / 2,
  });
  await page.waitForTimeout(600);
  expect(dist((await save()).camera)).toBeLessThan(dist(tpAfter.camera));
  report.touchpadPanAndPinch = true;
  await focus();
  await page.keyboard.press("q");
  const touchBefore = await save(),
    cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
  const touch = (type, points) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const tx = b.x + b.width / 2,
    ty = b.y + b.height / 2;
  await touch("touchStart", [[tx, ty]]);
  for (let i = 1; i <= 8; i++) await touch("touchMove", [[tx + i * 5, ty + i]]);
  await touch("touchEnd", []);
  await wait();
  const touchOrbit = await save();
  expect(delta(touchOrbit.camera, touchBefore.camera)).toBeGreaterThan(0.01);
  await touch("touchStart", [
    [tx - 30, ty],
    [tx + 30, ty],
  ]);
  for (let i = 1; i <= 8; i++)
    await touch("touchMove", [
      [tx - 30 - i * 2, ty],
      [tx + 30 + i * 2, ty],
    ]);
  await touch("touchEnd", []);
  await wait();
  const touchPinch = await save();
  expect(dist(touchPinch.camera)).toBeLessThan(dist(touchOrbit.camera));
  expect(matrices(touchPinch)).toEqual(matrices(before));
  report.touchOrbitAndPinch = true;
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await cdp.detach();
  await focus();
  await page.keyboard.press("7");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-projection",
    "orthographic",
  );
  await focus();
  await page.keyboard.press("+");
  await wait();
  const plan = await save();
  expect(plan.camera.projection).toBe("orthographic");
  expect(plan.camera.verticalSpan).toBeGreaterThan(0);
  await focus();
  await page.keyboard.press("3");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-projection",
    "perspective",
  );
  report.orthographic = true;
  await focus();
  await page.keyboard.press("0");
  await wait();
  const beforeWalk = await save();
  await page.getByRole("button", { name: "Recorrer", exact: true }).click();
  await page.getByLabel("Altura de ojos").fill("1.7");
  await focus();
  await page.keyboard.down("w");
  await page.waitForTimeout(220);
  await page.keyboard.up("w");
  await wait();
  const walking = await save();
  expect(walking.camera.position[1]).toBeGreaterThan(1.6);
  p = await point(walking, "Sofá Lino", true);
  if (p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height) {
    await page.mouse.click(p.x, p.y);
    await expect(tree("Sofá Lino")).toHaveAttribute("aria-pressed", "true");
    report.walkSelection = true;
  } else
    throw Error("Walk selection fixture outside viewport " + JSON.stringify(p));
  await focus();
  await page.keyboard.press("Escape");
  await wait();
  expect(delta((await save()).camera, beforeWalk.camera)).toBeLessThan(0.0001);
  report.walkReturn = true;
  await settings(async () => {
    await page
      .getByLabel("Al seleccionar en el gestor")
      .selectOption("isolate");
  });
  await tree("Mesa Arco").click();
  await wait();
  await expect(
    page.getByRole("button", { name: "Mueble", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  report.treeIsolation = true;
  await settings(async () => {
    await page.getByLabel("Al seleccionar en el gestor").selectOption("frame");
  });
  await tree("Sofá Lino").click();
  await wait();
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-scene-builds",
    builds,
  );
  report.noSceneRebuildForTransforms = true;
  await focus();
  await page.keyboard.press("7");
  await wait();
  const persisted = await save();
  await page.reload();
  await page.getByLabel("Buscar proyectos").fill(title);
  await page.locator(".project-card").first().click();
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-projection",
    "orthographic",
  );
  const reopened = await save();
  expect(reopened.camera.verticalSpan).toBeCloseTo(
    persisted.camera.verticalSpan,
    5,
  );
  report.orthographicPersistence = true;
  await page.screenshot({
    path: `examples/navigation-${native ? "native" : "web"}-${reportTag}.png`,
  });
  expect(report.errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.error = String(e);
  await page.screenshot({ path: "examples/navigation-0.4-failure.png" });
  throw e;
} finally {
  if (native && original)
    await page.evaluate(
      (o) =>
        Object.entries(o).forEach(([k, v]) =>
          v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v),
        ),
      original,
    );
  await writeFile(
    `examples/navigation-${native ? "native" : "web"}-${reportTag}-qa.json`,
    JSON.stringify(report, null, 2),
  );
  await hb.close();
  if (recording) {
    await page.close();
    await recording.saveAs("examples/navigation-0.4.webm");
  }
  await browser.close();
}
console.log(report);
