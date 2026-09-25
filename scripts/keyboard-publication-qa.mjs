import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile, cp, rename } from "node:fs/promises";
import path from "node:path";
const expect = baseExpect.configure({ timeout: 30000 }),
  report = {
    version: "0.4.1",
    date: new Date().toISOString(),
    publications: [],
    errors: [],
  };
let b = await chromium.connectOverCDP("http://127.0.0.1:9224");
try {
  const p = b.contexts()[0].pages()[0];
  for (const [title, folder] of [
    ["Estudio · Ejemplo 0.4", "publicacion-0.4.1"],
    ["Salón Serena · Demo verificada", "publicacion-demo-0.4.1"],
  ]) {
    if (await p.locator(".editor").count())
      await p.locator(".brand.compact").click();
    await p.locator(".project-card").filter({ hasText: title }).first().click();
    await p.getByRole("button", { name: "Exportar ↗", exact: true }).click();
    await p.getByRole("button", { name: /Configurador web ↗/ }).click();
    await expect(p.frameLocator("iframe").locator("canvas")).toBeVisible();
    const source = (
      await p.locator(".presentation-overlay header small").innerText()
    ).split(" · servidor local")[0];
    const manifest = JSON.parse(
      await readFile(path.join(source, "manifest.json"), "utf8"),
    );
    expect(manifest.runtimeVersion).toBe("0.4.1");
    const examples = path.resolve("examples"), target = path.resolve(examples, folder), archive = path.resolve(examples, folder + "-archive-" + Date.now());
    if (!target.startsWith(examples + path.sep) || !archive.startsWith(examples + path.sep)) throw Error("Invalid example path");
    try { await rename(target, archive); } catch (e) { if (e.code !== "ENOENT") throw e; }
    await cp(source, target, { recursive: true });
    report.publications.push({
      folder,
      runtimeVersion: manifest.runtimeVersion,
    });
    await p
      .getByRole("button", { name: "Volver al editor", exact: true })
      .click();
  }
  await b.close();
  b = await chromium.launch({ channel: "msedge", headless: true });
  const web = await b.newPage({ viewport: { width: 1100, height: 800 } });
  web.on("pageerror", (e) => report.errors.push(e.message));
  for (const pub of report.publications) {
    await web.goto("http://127.0.0.1:4178/" + pub.folder + "/");
    await expect(web.locator("canvas")).toBeVisible();
    await web.waitForTimeout(1000);
    await web.locator(".scene-viewport").focus();
    const before = await web.locator("canvas").screenshot();
    await web.keyboard.down("Shift");
    await web.keyboard.down("ArrowRight");
    await expect(web.locator(".gesture-hint")).toContainText("Girando cámara");
    await web.waitForTimeout(250);
    await web.keyboard.up("ArrowRight");
    await web.keyboard.up("Shift");
    const after = await web.locator("canvas").screenshot();
    expect(before.equals(after)).toBe(false);
    await expect(web.locator(".gesture-hint")).toHaveCount(0);
    pub.keyboardOrbit = true;
  }
  await web.getByRole("button", { name: "Sillón Oliva", exact: true }).click();
  await expect(
    web.getByRole("button", { name: "Sillón Oliva", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  report.variant = true;
  expect(report.errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.error = String(e);
  throw e;
} finally {
  await writeFile(
    "examples/publication-0.4.1-qa.json",
    JSON.stringify(report, null, 2),
  );
  await b.close();
}
console.log(report);
