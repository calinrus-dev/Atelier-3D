import { readFile, readdir, writeFile, cp } from "node:fs/promises";
import path from "node:path";
const root = path.join(process.env.APPDATA, "local.atelier3d.desktop/exports");
const reports = [];
for (const dir of await readdir(root)) {
  if (!dir.startsWith("recorrido-")) continue;
  try {
    const v = JSON.parse(
      await readFile(path.join(root, dir, "verification.json"), "utf8"),
    );
    const stream = v.streams[0];
    const { stat } = await import("node:fs/promises");
    const file = path.join(root, dir, "recorrido.mp4");
    const modified = (await stat(file)).mtimeMs;
    if (modified < Date.parse("2026-09-25T13:39:00Z")) continue;
    if (
      stream.codec_name !== "h264" ||
      stream.nb_read_frames !== "150" ||
      Number(stream.duration) !== 5
    )
      throw Error("Perfil incorrecto");
    reports.push({
      resolution: `${stream.width}x${stream.height}`,
      file,
      verification: v,
      modified,
    });
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}
const latest = [
  ...new Map(
    reports
      .sort((a, b) => a.modified - b.modified)
      .map((r) => [r.resolution, r]),
  ).values(),
];
for (const r of latest)
  await cp(
    r.file,
    `examples/recorrido-${r.resolution === "1280x720" ? "720p" : r.resolution}.mp4`,
  );
await writeFile(
  "examples/video-profiles-qa.json",
  JSON.stringify(latest, null, 2),
);
console.log(latest.map((r) => r.resolution));
