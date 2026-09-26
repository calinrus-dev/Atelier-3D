import { test, expect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
test("0.9.5: IFC en metros, metadatos y presupuesto PDF real", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:1420/qa.html");
  const ifc = await readFile("tests/fixtures/unit-wall.ifc", "utf8");
  const result = await page.evaluate(
    async ({ root, ifc }) => {
      const { convertIFC } = await import(root + "packages/scene-core/ifc.ts");
      const core = await import(root + "packages/scene-core/index.ts");
      const three = await import(root + "tests/browser-harness.ts");
      const { newProject } = await import(root + "packages/document/index.ts");
      const { ImageRenderer, fitCamera } = await import(
        root + "packages/viewer-runtime/render.ts"
      );
      const { budgetPDF } = await import(
        root + "packages/export-core/budget-pdf.ts"
      );
      const bytes = await convertIFC(
        new TextEncoder().encode(ifc).buffer,
        "Prueba IFC",
      );
      const loaded = await core.loadGLB(bytes),
        doc = newProject("Reforma · Ático de prueba");
      doc.nodes = core.importNodes(loaded.root, "a".repeat(64));
      doc.resources["a".repeat(64)] = {
        name: "unit-wall.glb",
        bytes: bytes.byteLength,
      };
      const element = doc.nodes.find(
        (n: { sourceInfo?: unknown }) => n.sourceInfo,
      )!;
      element.commercial = {
        sku: "P-001",
        manufacturer: "Taller Ático",
        unitPrice: 125.55,
      };
      const size = new three.Box3()
        .setFromObject(loaded.root)
        .getSize(new three.Vector3())
        .toArray();
      const cache = new core.AssetCache(async () => bytes),
        built = await core.buildScene(doc, cache);
      doc.camera = fitCamera(built.group);
      const render = new ImageRenderer(
        built.group,
        1000,
        640,
        false,
        doc.lighting,
      );
      await render.warm(doc.camera);
      const png = await render.png(doc.camera);
      render.dispose();
      const repeated = Array.from({ length: 36 }, (_, i) => ({
        ...structuredClone(element),
        id: "priced-" + i,
        parentId: null,
        name: `Concepto ${i + 1} · tapicería y acabado personalizado de longitud variable para revisar los saltos de línea`,
      }));
      doc.nodes.push(...repeated);
      doc.budget = {
        currency: "EUR",
        tax: 21,
        floorRate: 0,
        wallRate: 0,
        reference: "QA-095",
        notes: "Precios de prueba. Las superficies se revisan en obra.",
      };
      const response = await fetch("/fonts/NotoSans.ttf");
      const pdf = await budgetPDF(doc, png, await response.arrayBuffer());
      const b64 = (arr: Uint8Array) => {
        let text = "";
        for (let i = 0; i < arr.length; i += 32768)
          text += String.fromCharCode(...arr.subarray(i, i + 32768));
        return btoa(text);
      };
      built.dispose();
      await cache.dispose();
      core.disposeSource(loaded.root);
      let invalid = false;
      try {
        await convertIFC(new TextEncoder().encode("invalid").buffer, "bad.ifc");
      } catch {
        invalid = true;
      }
      return { size, source: element.sourceInfo, pdf: b64(pdf), invalid };
    },
    { root, ifc },
  );
  expect(result.size[0]).toBeCloseTo(2, 3);
  expect(result.size[1]).toBeCloseTo(3, 3);
  expect(result.size[2]).toBeCloseTo(0.2, 3);
  expect(result.source.expressId).toBe(18);
  expect(result.invalid).toBe(true);
  expect(errors).toEqual([]);
  await mkdir("examples/release-0.9.5", { recursive: true });
  await writeFile(
    "examples/release-0.9.5/presupuesto-qa.pdf",
    Buffer.from(result.pdf, "base64"),
  );
  await writeFile(
    "examples/release-0.9.5/ifc-pdf.json",
    JSON.stringify({ ...result, pdf: undefined }, null, 2),
  );
});
