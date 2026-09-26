import { spawnSync } from "node:child_process";
import { mkdir, copyFile } from "node:fs/promises";
const inherited = JSON.parse(process.env.TAURI_CONFIG || "{}");
const result = spawnSync(
  "cargo",
  [
    "build",
    "--locked",
    "--release",
    "--manifest-path",
    "apps/desktop/src-tauri/Cargo.toml",
    "--bin",
    "atelier-video",
  ],
  {
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      TAURI_CONFIG: JSON.stringify({
        ...inherited,
        bundle: { ...inherited.bundle, resources: null },
      }),
    },
  },
);
if (result.status !== 0)
  throw Error("No se pudo construir el codificador integrado");
const target = "apps/desktop/src-tauri/resources/video/atelier-video.exe";
await mkdir("apps/desktop/src-tauri/resources/video", { recursive: true });
await copyFile(
  "apps/desktop/src-tauri/target/release/atelier-video.exe",
  target,
);
if (process.env.ATELIER_SIGN_CERT_SHA1) {
  const signed = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      "scripts/sign-windows.ps1",
      "-BinaryPath",
      target,
    ],
    { stdio: "inherit", windowsHide: true },
  );
  if (signed.status !== 0)
    throw Error("No se pudo firmar el codificador integrado");
}
