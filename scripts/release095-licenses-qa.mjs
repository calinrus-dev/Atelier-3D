import { chromium, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const url = (await readFile(".local-test/manager095-url.txt", "utf8")).trim();
const browser = await chromium.launch({ channel: "msedge", headless: true }),
  p = await browser.newPage({ viewport: { width: 1240, height: 800 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const native = await chromium.connectOverCDP("http://127.0.0.1:9224"),
  app = native.contexts()[0].pages()[0];
const invoke = (command, args = {}) =>
  app.evaluate(
    ({ command, args }) => window.__TAURI_INTERNALS__.invoke(command, args),
    { command, args },
  );
const report = { version: "0.9.5", date: new Date().toISOString() };
try {
  await p.goto(url);
  await p.getByRole("heading", { name: "Nueva licencia" }).waitFor();
  const before = await (await fetch(url + "list")).json();
  const active = await invoke("license_status");
  expect(active.active).toBe(true);
  const subject = "QA 0.9.5 · Emisión " + Date.now(),
    device = "b".repeat(64);
  await p.getByLabel("Titular", { exact: true }).fill(subject);
  await p.getByLabel("Código del equipo", { exact: true }).fill(device);
  const response = p.waitForResponse(
    (r) => r.url() === url + "issue" && r.request().method() === "POST",
  );
  await p.getByRole("button", { name: "Generar licencia de 30 días" }).click();
  const issued = await (await response).json();
  expect(issued.error).toBeUndefined();
  expect(issued.claims.expires_at - issued.claims.issued_at).toBe(2592000);
  await expect(
    p.getByText("Licencia firmada y guardada en Llaves.", { exact: true }),
  ).toBeVisible();
  const filepath = path.join(
    before.folder,
    issued.claims.id + ".atelier-license",
  );
  expect(await readFile(filepath, "utf8")).toBe(issued.text);
  expect(await (await fetch(url + "file/" + issued.claims.id)).text()).toBe(
    issued.text,
  );
  report.automaticSave = true;
  const rejected = await invoke("license_activate", {
    text: issued.text,
  }).catch(String);
  expect(rejected).toContain("equipo");
  const envelope = JSON.parse(issued.text);
  const claims = JSON.parse(Buffer.from(envelope.payload, "base64"));
  claims.expires_at += 86400;
  envelope.payload = Buffer.from(JSON.stringify(claims)).toString("base64");
  expect(
    await invoke("license_activate", { text: JSON.stringify(envelope) }).catch(
      String,
    ),
  ).toContain("firma");
  expect((await invoke("license_status")).active).toBe(true);
  report.signedDeviceAndTamper = true;
  expect(
    (
      await fetch(url + "issue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://example.com",
        },
        body: JSON.stringify({ subject: "No emitir", device }),
      })
    ).status,
  ).toBe(403);
  report.originGuard = true;
  await p.getByLabel("Buscar licencias").fill(subject);
  const row = p.locator(".license").filter({ hasText: subject });
  await expect(row).toHaveCount(1);
  await row.getByRole("button", { name: "Preparar renovación" }).click();
  await expect(p.getByLabel("Titular", { exact: true })).toHaveValue(subject);
  await expect(p.getByLabel("Código del equipo", { exact: true })).toHaveValue(
    device,
  );
  expect((await (await fetch(url + "list")).json()).licenses.length).toBe(
    before.licenses.length + 1,
  );
  await p.screenshot({ path: "examples/release-0.9.5/licencias.png" });
  await row.getByRole("button", { name: "Archivar", exact: true }).click();
  await expect(
    p.getByText("Licencia movida a Llaves / Archivadas.", { exact: true }),
  ).toBeVisible();
  expect(
    (await (await fetch(url + "list")).json()).licenses.some(
      (l) => l.id === issued.claims.id,
    ),
  ).toBe(false);
  expect(
    await readFile(
      path.join(
        before.folder,
        "Archivadas",
        issued.claims.id + ".atelier-license",
      ),
      "utf8",
    ),
  ).toBe(issued.text);
  report.archive = true;
  report.testLicenseId = issued.claims.id;
  await p.getByLabel("Buscar licencias").fill("");
  await p.emulateMedia({ colorScheme: "light" });
  await p.screenshot({ path: "examples/release-0.9.5/licencias-claro.png" });
  expect(errors).toEqual([]);
  report.pass = true;
  console.log(
    "Generador: emisión automática, firma, vínculo, búsqueda, renovación y archivo verificados",
  );
} finally {
  report.errors = errors;
  await writeFile(
    "examples/release-0.9.5/licencias.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
  await native.close();
}
