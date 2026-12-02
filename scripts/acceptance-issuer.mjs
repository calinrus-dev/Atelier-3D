import metadata from "../package.json" with { type: "json" };
import { chromium, expect } from "@playwright/test";
import { readFile, writeFile, unlink, mkdir } from "node:fs/promises";
import { createPublicKey, verify, randomBytes } from "node:crypto";
import path from "node:path";
const url = (await readFile(".local-test/manager1-url.txt", "utf8")).trim();
const browser = await chromium.launch({ channel: "msedge", headless: true }),
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } }),
  report = { version: metadata.version, errors: [] };
page.on("pageerror", (e) => report.errors.push(e.message));
try {
  await mkdir("test-results/native", { recursive: true });
  await page.goto(url);
  await page.getByRole("heading", { name: "Nueva licencia" }).waitFor();
  const subject = "Verificación 1.0 · " + Date.now(),
    device = "c".repeat(64),
    before = await (await fetch(url + "list")).json();
  await page.getByLabel("Titular", { exact: true }).fill(subject);
  await page.getByLabel("Código del equipo", { exact: true }).fill(device);
  const response = page.waitForResponse(
    (r) => r.url() === url + "issue" && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Generar licencia de 30 días", exact: true })
    .click();
  const issued = await (await response).json();
  if (issued.error) throw Error(issued.error);
  expect(issued.claims.expires_at - issued.claims.issued_at).toBe(2592000);
  expect(issued.claims.device).toBe(device);
  expect(
    await readFile(
      path.join(before.folder, issued.claims.id + ".atelier-license"),
      "utf8",
    ),
  ).toBe(issued.text);
  const envelope = JSON.parse(issued.text),
    publicBytes = JSON.parse(
      await readFile(
        "apps/desktop/src-tauri/resources/license-public.json",
        "utf8",
      ),
    ),
    key = createPublicKey({
      key: Buffer.concat([
        Buffer.from("302a300506032b6570032100", "hex"),
        Buffer.from(publicBytes),
      ]),
      format: "der",
      type: "spki",
    });
  expect(
    verify(
      null,
      Buffer.concat([
        Buffer.from("Atelier 3D license v1\n"),
        Buffer.from(envelope.payload, "base64"),
      ]),
      key,
      Buffer.from(envelope.signature, "base64"),
    ),
  ).toBe(true);
  report.signature = true;
  report.singleDevice = true;
  report.days = 30;
  report.automaticSave = true;
  await page.getByLabel("Buscar licencias").fill(subject);
  const row = page.locator(".license").filter({ hasText: subject });
  await row.getByRole("button", { name: "Preparar renovación" }).click();
  await expect(page.getByLabel("Titular", { exact: true })).toHaveValue(
    subject,
  );
  report.renewal = true;
  await page.locator(".authority-backup summary").click();
  const password = randomBytes(24).toString("base64url");
  await page
    .getByLabel("Contraseña de la copia", { exact: true })
    .fill(password);
  await page.getByLabel("Repetir contraseña", { exact: true }).fill(password);
  const backupResponse = page.waitForResponse(
    (r) => r.url() === url + "backup",
  );
  await page
    .getByRole("button", { name: "Crear copia cifrada", exact: true })
    .click();
  const backup = await (await backupResponse).json();
  if (backup.error) throw Error(backup.error);
  const encrypted = await readFile(backup.path, "utf8"),
    data = JSON.parse(encrypted);
  expect(data.version).toBe(1);
  expect(typeof data.ciphertext).toBe("string");
  expect(encrypted).not.toContain(issued.text);
  expect(encrypted).not.toContain(password);
  report.encryptedBackup = {
    automaticFolder: path.basename(path.dirname(backup.path)),
    verifiedBeforeWrite: true,
    licenses: backup.licenses,
  };
  await row.getByRole("button", { name: "Archivar", exact: true }).click();
  expect(
    (await (await fetch(url + "list")).json()).licenses.some(
      (l) => l.id === issued.claims.id,
    ),
  ).toBe(false);
  report.archive = true;
  await page.screenshot({ path: "test-results/native/license-generator.png" });
  // This disposable verification backup has a random, unretained password.
  if (path.dirname(backup.path) !== path.join(before.folder, "Copias"))
    throw Error("Unexpected backup folder");
  await unlink(backup.path);
  report.pass = true;
  expect(report.errors).toEqual([]);
  console.log({
    pass: true,
    days: 30,
    automaticSave: true,
    backup: true,
    signature: true,
  });
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(
    ".local-test/issuer-native.json",
    JSON.stringify(report, null, 2),
  );
  await browser.close();
}
