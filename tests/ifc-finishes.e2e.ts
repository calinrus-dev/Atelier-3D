import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("reabre y publica un IFC con mapa métrico, brillo textil y cepillado orientado", async ({
  page,
}) => {
  const ifc = await readFile("tests/fixtures/unit-wall.ifc", "utf8");
  const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
  await page.goto("http://127.0.0.1:1420/qa.html");
  const result = await page.evaluate(
    async ({ root, ifc }) => {
      const { inspectIFCFinish }: typeof import("./ifc-finishes-browser") =
        await import(root + "tests/ifc-finishes-browser.ts");
      return inspectIFCFinish(ifc);
    },
    { root, ifc },
  );
  expect(result.originalUV).toBe(false);
  expect(result.originalCommercial).toBe("COSTE-PRIVADO-GLB");
  expect(result.publishedCommercial).toBe(false);
  for (const material of [result.editor, result.published]) {
    expect(material.uv).toBe(true);
    expect(material.groutColumns).toBe(6);
    expect(material.anisotropy).toBeCloseTo(0.8);
    expect(material.angle).toBeCloseTo(Math.PI / 4);
    expect(material.sheen).toBe(1);
    expect(material.tint).toBe("bca595");
    expect(material.roughness).toBeCloseTo(0.65);
    expect(material.repeat).toEqual([4, 4]);
    expect(material.rotation).toBeCloseTo(Math.PI / 6);
  }
});
