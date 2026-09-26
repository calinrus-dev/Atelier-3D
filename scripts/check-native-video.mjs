import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
const text = execFileSync(
  "apps/desktop/src-tauri/resources/video/atelier-video.exe",
  ["--probe"],
  { encoding: "utf8", windowsHide: true, timeout: 60000 },
);
const result = JSON.parse(text.trim());
if (
  result.codec !== "h264" ||
  result.frames !== 6 ||
  result.width !== 64 ||
  result.height !== 64 ||
  !result.audio
)
  throw Error("El codificador integrado no supera la prueba H.264/AAC.");
await mkdir("test-results", { recursive: true });
await writeFile(
  "test-results/native-video.json",
  JSON.stringify({ pass: true, ...result }, null, 2),
);
console.log("H.264/AAC: seis fotogramas codificados y decodificados.");
