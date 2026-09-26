import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const native = process.argv.includes("--native"),
  expect = baseExpect.configure({ timeout: 30000 });
const b = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9224")
  : await chromium.launch({ channel: "msedge", headless: true });
const p = native
  ? b.contexts()[0].pages()[0]
  : await b.newPage({ viewport: { width: 1440, height: 960 } });
const version = JSON.parse(await readFile("package.json", "utf8")).version,
  title = `QA Controles ${Date.now()}`;
const report = { version, native, date: new Date().toISOString(), errors: [] };
p.setDefaultTimeout(30000);
p.on("pageerror", (e) => report.errors.push(e.message));
let original;
const viewport = p.locator(".scene-viewport"),
  pause = () => p.waitForTimeout(350);
const save = async () => {
  await p.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    p.getByText("Proyecto guardado en disco.", { exact: true }),
  ).toBeVisible();
  return p.evaluate(
    async ({ native, title }) => {
      if (native) {
        const i = window.__TAURI_INTERNALS__.invoke;
        const items = await i("recent_projects");
        return i("read_project", {
          id: items.find((x) => x.name === title).id,
        });
      }
      const r = JSON.parse(localStorage.getItem("atelier-recents")).find(
        (x) => x.name === title,
      );
      return JSON.parse(localStorage.getItem("atelier-project-" + r.id));
    },
    { native, title },
  );
};
const difference = (a, b) =>
  Math.max(
    ...[...a.position, ...a.target].map((v, i) =>
      Math.abs(v - [...b.position, ...b.target][i]),
    ),
  );
const distance = (c) =>
  Math.hypot(...c.position.map((v, i) => v - c.target[i]));
try {
  if (!native) await p.goto("http://127.0.0.1:1420");
  await mkdir("examples/controls-0.6", { recursive: true });
  original = await p.evaluate(() =>
    Object.fromEntries(
      ["atelier-navigation", "atelier-shortcuts-v1"].map((k) => [
        k,
        localStorage.getItem(k),
      ]),
    ),
  );
  if (await p.locator(".editor").count())
    await p.locator(".brand.compact").click();
  await p.getByRole("button", { name: "Plantillas", exact: true }).click();
  await p.getByRole("button", { name: /Salón Serena/ }).click();
  await p
    .getByRole("button", { name: "Confirmar importación", exact: true })
    .click();
  await p.locator(".project-title input").fill(title);
  await p
    .locator(".tree-node")
    .filter({ hasText: "Sofá Lino" })
    .first()
    .click();
  await pause();
  await p.getByRole("button", { name: "Ayuda", exact: true }).click();
  const move = p.getByRole("button", {
    name: "Cambiar atajo: Mover pieza",
    exact: true,
  });
  await move.click();
  await p.keyboard.press("f");
  await expect(p.getByRole("alert")).toContainText("Ya se usa");
  await p.keyboard.press("g");
  await expect(move).toContainText("G");
  report.conflictAndRemap = true;
  await p
    .getByRole("button", { name: "Cambiar atajo: Acercar", exact: true })
    .click();
  await p.keyboard.press("y");
  await p.getByLabel("Buscar acción", { exact: true }).fill("mover");
  await expect(p.locator(".shortcut-row")).toHaveCount(1);
  await p.getByLabel("Buscar acción", { exact: true }).fill("");
  await p.screenshot({
    path: `examples/controls-0.6/help-${native ? "native" : "web"}.png`,
  });
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await p.getByRole("tab", { name: "Edición", exact: true }).click();
  await viewport.focus();
  await p.keyboard.press("g");
  await expect(
    p.getByRole("button", { name: "Mover", exact: true }).first(),
  ).toHaveAttribute("aria-pressed", "true");
  await p.keyboard.press("q");
  await p.keyboard.press("m");
  await expect(
    p.getByRole("button", { name: "Seleccionar", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  report.executedRemap = true;
  const base = (await save()).camera;
  await viewport.focus();
  await p.keyboard.press("+");
  await pause();
  expect(difference((await save()).camera, base)).toBeLessThan(1e-6);
  await viewport.focus();
  await p.keyboard.press("y");
  await pause();
  expect(distance((await save()).camera)).toBeLessThan(distance(base));
  report.zoomRemap = true;
  await p.getByRole("button", { name: "Configuración", exact: true }).click();
  await p.getByLabel("Arrastre con botón derecho").selectOption("orbit");
  await p
    .getByLabel("Velocidad del zoom", { exact: true })
    .selectOption("0.75");
  await p
    .getByLabel("Movimiento XR", { exact: true })
    .selectOption("continuous");
  await p.getByLabel("Velocidad al caminar", { exact: true }).selectOption("1");
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  const before = await save();
  const box = await p.locator("canvas").boundingBox();
  const x = box.x + box.width * 0.55,
    y = box.y + box.height * 0.42;
  await p.mouse.move(x, y);
  await p.mouse.down({ button: "right" });
  await p.mouse.move(x + 80, y + 30, { steps: 12 });
  await p.mouse.up({ button: "right" });
  await pause();
  const after = await save();
  expect(difference(after.camera, before.camera)).toBeGreaterThan(0.05);
  expect(after.nodes.map((n) => n.matrix)).toEqual(
    before.nodes.map((n) => n.matrix),
  );
  await expect(p.locator(".context-menu")).toHaveCount(0);
  report.rightOrbitKeepsObjects = true;
  await p.mouse.move(x, y);
  await p.keyboard.down("Shift");
  await p.mouse.down({ button: "right" });
  await p.mouse.move(x + 60, y, { steps: 8 });
  await p.mouse.up({ button: "right" });
  await p.keyboard.up("Shift");
  await pause();
  const pan = (await save()).camera;
  expect(distance(pan)).toBeCloseTo(distance(after.camera), 5);
  expect(difference(pan, after.camera)).toBeGreaterThan(0.01);
  report.rightPan = true;
  await p.mouse.move(x, y);
  await p.mouse.wheel(0, -100);
  await pause();
  const zoomed = (await save()).camera;
  expect(distance(zoomed)).toBeLessThan(distance(pan));
  await p.mouse.move(x, y);
  await p.mouse.wheel(0, 100);
  await pause();
  expect(distance((await save()).camera)).toBeGreaterThan(distance(zoomed));
  report.wheelBothDirections = true;
  await viewport.getByRole("button", { name: "Recorrer", exact: true }).click();
  await pause();
  await viewport
    .locator("summary")
    .filter({ hasText: "Ajustes de recorrido" })
    .click();
  await expect(
    viewport.getByLabel("Movimiento XR", { exact: true }),
  ).toHaveValue("continuous");
  await viewport
    .getByLabel("Movimiento XR", { exact: true })
    .selectOption("teleport");
  await viewport
    .getByLabel("Ángulo de giro XR", { exact: true })
    .selectOption("45");
  await viewport
    .locator("summary")
    .filter({ hasText: "Ajustes de recorrido" })
    .click();
  report.quickWalkSettings = true;
  const walking = (await save()).camera;
  await p.mouse.move(x, y);
  await p.mouse.down({ button: "right" });
  await p.mouse.move(x + 70, y, { steps: 8 });
  await p.mouse.up({ button: "right" });
  await pause();
  expect(difference((await save()).camera, walking)).toBeGreaterThan(0.01);
  report.rightLook = true;
  if (native) {
    // WebView2 rejects pointer lock (WrongDocumentError). Test the supported
    // right-drag path above and ensure no unusable capture control is offered.
    await expect(
      p.getByRole("button", { name: "Mirada libre", exact: true }),
    ).toHaveCount(0);
    report.nativeLookMode = "drag; pointer lock unavailable in WebView2";
  } else {
    await p.getByRole("button", { name: "Mirada libre", exact: true }).click();
    await expect
      .poll(() => p.evaluate(() => !!document.pointerLockElement))
      .toBe(true);
    await p.mouse.move(x + 95, y + 10);
    await p.keyboard.press("Escape");
    await expect
      .poll(() => p.evaluate(() => !!document.pointerLockElement))
      .toBe(false);
    report.pointerLockAndEscape = true;
  }
  await save();
  await p.reload();
  await p
    .getByRole("button", { name: new RegExp(title) })
    .first()
    .click();
  expect(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("atelier-shortcuts-v1")).move,
    ),
  ).toBe("G");
  expect(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("atelier-navigation")).xrAngle,
    ),
  ).toBe(45);
  report.persistsRestart = true;
  await p.getByRole("button", { name: "Ayuda", exact: true }).click();
  await p
    .getByRole("button", { name: "Restablecer todos los atajos", exact: true })
    .click();
  await expect(
    p.getByRole("button", { name: "Cambiar atajo: Mover pieza", exact: true }),
  ).toContainText("M");
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  expect(report.errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.failure = String(e);
  await p
    .screenshot({
      path: `examples/controls-0.6/failure-${native ? "native" : "web"}.png`,
    })
    .catch(() => {});
  throw e;
} finally {
  if (original)
    await p
      .evaluate((o) => {
        for (const [k, v] of Object.entries(o)) {
          if (v === null) localStorage.removeItem(k);
          else localStorage.setItem(k, v);
        }
        window.dispatchEvent(new Event("atelier-shortcuts"));
      }, original)
      .catch(() => {});
  await writeFile(
    `examples/controls-${native ? "native" : "web"}-0.6-qa.json`,
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
console.log(report);
