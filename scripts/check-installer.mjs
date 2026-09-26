import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import { chromium, expect } from "@playwright/test";
if (process.platform !== "win32" || process.env.GITHUB_ACTIONS !== "true")
  throw Error(
    "Esta instalación de prueba se ejecuta solo en un runner Windows desechable de GitHub.",
  );
const pkg = JSON.parse(await readFile("package.json", "utf8"));
const dir = await mkdtemp(path.join(os.tmpdir(), "atelier-install-"));
const installer = path.resolve(
  `release/Atelier 3D_${pkg.version}_x64-setup.exe`,
);
execFileSync(installer, ["/S", `/D=${dir}`], {
  windowsHide: true,
  timeout: 180000,
});
const executable = path.join(dir, "atelier-3d.exe");
await stat(executable);
await stat(path.join(dir, "runtime/atelier-video.exe"));
async function inspect(root) {
  for (const item of await readdir(root, { withFileTypes: true })) {
    const p = path.join(root, item.name);
    if (item.isDirectory()) await inspect(p);
    else if (
      /license-manager|issuer-key|\.atelier-license$|\.pfx$|\.md$|^readme/i.test(
        item.name,
      )
    )
      throw Error("Archivo interno instalado: " + item.name);
  }
}
await inspect(dir);
const server = net.createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
await new Promise((resolve) => server.close(resolve));
const app = spawn(executable, [], {
  windowsHide: true,
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-address=127.0.0.1 --remote-debugging-port=${port}`,
  },
});
let browser;
const errors = [];
try {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    try {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, {
        timeout: 1000,
      });
      break;
    } catch {
      if (app.exitCode !== null)
        throw Error("La aplicación se cerró durante el arranque.");
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  if (!browser) throw Error("No se pudo abrir el ejecutable instalado.");
  const context = browser.contexts()[0];
  if (!context) throw Error("WebView2 no ha creado su contexto de navegador.");
  // CDP can accept a connection before Tauri creates the first page on a clean
  // Windows profile. Wait for that page instead of racing WebView2 startup.
  const page =
    context.pages()[0] ??
    (await context.waitForEvent("page", { timeout: 30000 }));
  page.on("pageerror", (e) => errors.push(e.message));
  await expect(
    page.getByRole("heading", { name: "Licencia de este equipo" }),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.getByLabel("Código del equipo")).not.toHaveValue("");
  await page.screenshot({ path: "test-results/activation.png" });
  if (errors.length) throw Error(errors.join("\n"));
  await writeFile(
    "test-results/installer.json",
    JSON.stringify(
      {
        pass: true,
        version: pkg.version,
        activationVisible: true,
        nativeRuntimeInstalled: true,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  if (browser) await browser.close();
  if (app.exitCode === null) app.kill();
}
