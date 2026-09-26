import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import validator from "gltf-validator";
const manifest = JSON.parse(
    await readFile("public/catalog/manifest.json", "utf8"),
  ),
  results = [];
for (const item of manifest.items) {
  const bytes = await readFile("public/catalog/" + item.file),
    hash = createHash("sha256").update(bytes).digest("hex");
  if (hash !== item.sha256 || bytes.length !== item.bytes)
    throw Error("Hash incorrecto: " + item.id);
  const report = await validator.validateBytes(new Uint8Array(bytes), {
    uri: item.file,
  });
  results.push({
    id: item.id,
    sha256: hash,
    bytes: bytes.length,
    errors: report.issues.numErrors,
    warnings: report.issues.numWarnings,
    messages: report.issues.messages,
    credits: item.credits,
  });
  if (report.issues.numErrors)
    throw Error(item.id + ": " + JSON.stringify(report.issues));
}
await mkdir("examples", { recursive: true });
await writeFile(
  "examples/catalog-validation.json",
  JSON.stringify(
    { date: new Date().toISOString(), models: results.length, results },
    null,
    2,
  ),
);
console.log(
  `${results.length} GLB: hashes y validación comprobados; ${results.reduce((n, r) => n + r.warnings, 0)} avisos.`,
);
