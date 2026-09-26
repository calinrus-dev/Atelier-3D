import { chromium, expect as baseExpect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
const expect = baseExpect.configure({ timeout: 30000 });
const browser = await chromium.connectOverCDP("http://127.0.0.1:9224"),
  p = browser.contexts()[0].pages()[0];
const issuerBrowser = await chromium.launch({
    channel: "msedge",
    headless: true,
  }),
  manager = await issuerBrowser.newPage();
const version = JSON.parse(await readFile("package.json", "utf8")).version;
const report = { version, date: new Date().toISOString(), errors: [] };
p.on("pageerror", (e) => report.errors.push(e.message));
manager.on("pageerror", (e) => report.errors.push(e.message));
const invoke = (command, args = {}) =>
  p.evaluate(
    ({ command, args }) => window.__TAURI_INTERNALS__.invoke(command, args),
    { command, args },
  );
try {
  await mkdir("examples/controls-0.6", { recursive: true });
  const initial = await invoke("license_status");
  report.initiallyActive = initial.active;
  if (!initial.active) {
    await expect(
      p.getByRole("dialog", { name: "Activación de Atelier 3D" }),
    ).toBeVisible();
    expect(await invoke("store_asset", { data: "" }).catch(String)).toContain(
      "licencia",
    );
    report.nativeGuard = true;
  }
  const own = await readFile(
    path.join(
      process.env.LOCALAPPDATA,
      "Atelier3D-LicenseManager/mi-licencia-30-dias.atelier-license",
    ),
    "utf8",
  );
  const envelope = JSON.parse(own);
  const claims = JSON.parse(Buffer.from(envelope.payload, "base64"));
  claims.expires_at += 100000;
  envelope.payload = Buffer.from(JSON.stringify(claims)).toString("base64");
  expect(
    await invoke("license_activate", { text: JSON.stringify(envelope) }).catch(
      String,
    ),
  ).toContain("firma");
  const activated = await invoke("license_activate", { text: own });
  expect(activated.active).toBe(true);
  expect(activated.license.expires_at - activated.license.issued_at).toBe(
    30 * 86400,
  );
  await p.evaluate(() => window.dispatchEvent(new Event("atelier-license")));
  await expect(
    p.getByRole("button", { name: "Configuración", exact: true }),
  ).toBeVisible();
  report.signatureAndActivation = true;
  const managerUrl = await readFile(
    path.join(
      process.env.LOCALAPPDATA,
      "Atelier3D-LicenseManager/manager-url.txt",
    ),
    "utf8",
  );
  await manager.goto(managerUrl);
  await manager.getByLabel("Titular", { exact: true }).fill("QA · Otro equipo");
  await manager
    .getByLabel("Código del equipo", { exact: true })
    .fill("b".repeat(64));
  const issueResponse = manager.waitForResponse(
    (r) => r.url().endsWith("/issue") && r.request().method() === "POST",
  );
  await manager
    .getByRole("button", { name: "Generar licencia de 30 días", exact: true })
    .click();
  const issued = await (await issueResponse).json();
  expect(issued.error).toBeUndefined();
  expect(
    await invoke("license_activate", { text: issued.text }).catch(String),
  ).toContain("otro equipo");
  expect((await invoke("license_status")).license.id).toBe(
    activated.license.id,
  );
  report.wrongDevicePreservesCurrent = true;
  await expect(manager.locator("#dates")).toContainText("hasta");
  const download = manager.waitForEvent("download");
  await manager
    .getByRole("button", { name: "Guardar licencia…", exact: true })
    .click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.atelier-license$/);
  await file.saveAs("examples/controls-0.6/other-device-test.atelier-license");
  expect(
    JSON.parse(
      await readFile(
        "examples/controls-0.6/other-device-test.atelier-license",
        "utf8",
      ),
    ),
  ).toEqual(JSON.parse(issued.text));
  report.issuerDownload = true;
  expect(
    (
      await fetch(new URL("issue", managerUrl), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://invalid.example",
        },
        body: JSON.stringify({ subject: "invalid", device: "b".repeat(64) }),
      })
    ).status,
  ).toBe(403);
  report.crossOriginBlocked = true;
  await p.reload();
  await expect(
    p.getByRole("button", { name: "Configuración", exact: true }),
  ).toBeVisible();
  expect((await invoke("license_status")).active).toBe(true);
  report.persistsReload = true;
  await p.getByRole("button", { name: "Configuración", exact: true }).click();
  await p
    .locator("summary")
    .filter({ hasText: /^Licencia$/ })
    .click();
  await expect(p.getByText("Licencia activa", { exact: true })).toBeVisible();
  await p.screenshot({ path: "examples/controls-0.6/native-license.png" });
  await p.getByRole("button", { name: "Cerrar", exact: true }).click();
  await manager.screenshot({
    path: "examples/controls-0.6/license-manager.png",
  });
  expect(report.errors).toEqual([]);
  report.pass = true;
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(
    "examples/license-native-0.6-qa.json",
    JSON.stringify(report, null, 2),
  );
  await issuerBrowser.close();
  await browser.close();
}
console.log(report);
