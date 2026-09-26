import { chromium, expect } from "@playwright/test";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = await readdir("dist/desktop/assets"),
  chunk = files.find((f) => /^ifc-[^.]+\.js$/.test(f)),
  ifc = await readFile("tests/fixtures/unit-wall.ifc", "utf8");
if (!chunk) throw Error("No IFC chunk");
const b = await chromium.connectOverCDP("http://127.0.0.1:9224"),
  p = b.contexts()[0].pages()[0],
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  const result = await p.evaluate(
    async ({ chunk, ifc }) => {
      const { convertIFC } = await import("/assets/" + chunk);
      const buffer = await convertIFC(
        new TextEncoder().encode(ifc).buffer,
        "unit-wall.ifc",
      );
      const data = btoa(String.fromCharCode(...new Uint8Array(buffer)));
      const hash = await window.__TAURI_INTERNALS__.invoke("store_asset", {
        data,
      });
      return { data, hash };
    },
    { chunk, ifc },
  );
  const bytes = Buffer.from(result.data, "base64");
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(result.hash);
  const doc = JSON.parse(
    bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"),
  );
  expect(doc.nodes.some((n) => n.extras?.sourceInfo?.expressId === 18)).toBe(
    true,
  );
  expect(errors).toEqual([]);
  await writeFile("examples/release-0.9.5/ifc-native.glb", bytes);
  await writeFile(
    "examples/release-0.9.5/ifc-native.json",
    JSON.stringify(
      {
        pass: true,
        production: true,
        bytes: bytes.length,
        hash: result.hash,
        sourceInfo: doc.nodes.map((n) => n.extras?.sourceInfo).filter(Boolean),
        errors,
        fileDialog:
          "La automatización perdió foco; selección de archivo no completada por UI",
      },
      null,
      2,
    ),
  );
  console.log(
    "IFC: WASM de producción, conversión y almacenamiento nativo verificados",
  );
} finally {
  await b.close();
}
