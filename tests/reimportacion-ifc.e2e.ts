import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("reimportar un IFC detecta una pared sustituida aunque conserve el nombre", async ({
  page,
  baseURL,
}) => {
  const original = await readFile("tests/fixtures/unit-wall.ifc", "utf8");
  const replacement = original
    .replace(
      "#18=IFCWALLSTANDARDCASE('2YvctVUKr0kugbFTf53O9L'",
      "#118=IFCWALLSTANDARDCASE('1YvctVUKr0kugbFTf53O9L'",
    )
    .replace("2000.,200.", "2500.,200.");
  expect(replacement).toContain(
    "#118=IFCWALLSTANDARDCASE('1YvctVUKr0kugbFTf53O9L'",
  );
  await page.goto(new URL("/qa.html", baseURL ?? "http://127.0.0.1:1420").href);
  const result = await page.evaluate(
    async ({ root, original, replacement }) => {
      const { convertIFC }: typeof import("../packages/scene-core/ifc") =
        await import(root + "packages/scene-core/ifc.ts");
      const {
        AssetCache,
        sha256,
        importNodes,
      }: typeof import("../packages/scene-core") = await import(
        root + "packages/scene-core/index.ts"
      );
      const { newProject }: typeof import("../packages/document") =
        await import(root + "packages/document/index.ts");
      const { bindSource }: typeof import("../packages/document/sources") =
        await import(root + "packages/document/sources.ts");
      const {
        prepareReimport,
        applyReimport,
      }: typeof import("../packages/scene-core/reimport") = await import(
        root + "packages/scene-core/reimport.ts"
      );

      const name = "edificio.ifc";
      const convert = (source: string) =>
        convertIFC(new TextEncoder().encode(source).buffer, name);
      const first = await convert(original);
      const second = await convert(replacement);
      const originalHash = await sha256(first);
      const replacementHash = await sha256(second);
      const cache = new AssetCache(async (hash) => {
        if (hash === originalHash) return first;
        if (hash === replacementHash) return second;
        throw Error("Recurso de prueba desconocido");
      });
      try {
        const doc = newProject("Revisión de proyecto");
        doc.nodes = importNodes(
          (await cache.get(originalHash)).root,
          originalHash,
        );
        doc.resources[originalHash] = { name, bytes: first.byteLength };
        bindSource(doc.nodes, name);
        const wall = doc.nodes.find(
          (node) => node.sourceInfo?.expressId === 18,
        )!;
        wall.commercial = { sku: "ORIGINAL" };
        const oldPart = doc.nodes.find((node) => node.parentId === wall.id)!;
        oldPart.materials["0"] = { color: "#b28f65" };
        const source = doc.nodes.find((node) => node.sourceBinding)!;
        const plan = await prepareReimport(
          doc,
          source.id,
          replacementHash,
          name,
          cache,
          false,
        );
        const updated = applyReimport(
          doc,
          plan,
          {},
          {
            acceptPaths: false,
            removeMissing: true,
            bytes: second.byteLength,
          },
        );
        const newWall = updated.nodes.find((node) => node.sourceInfo)!;
        const newPart = updated.nodes.find(
          (node) => node.parentId === newWall.id,
        )!;
        return {
          newEntity: newWall.sourceInfo!.expressId,
          oldGlobalId: wall.sourceKey,
          newGlobalId: newWall.sourceKey,
          removed: plan.removed.includes(wall.name),
          added: plan.added.includes(newWall.name),
          sameWall: wall.id === newWall.id,
          samePart: oldPart.id === newPart.id,
          sku: newWall.commercial?.sku ?? null,
          materials: newPart.materials,
        };
      } finally {
        await cache.dispose();
      }
    },
    {
      root: "/@fs/" + process.cwd().replaceAll("\\", "/") + "/",
      original,
      replacement,
    },
  );
  expect(result).toEqual({
    newEntity: 118,
    oldGlobalId: "2YvctVUKr0kugbFTf53O9L",
    newGlobalId: "1YvctVUKr0kugbFTf53O9L",
    removed: true,
    added: true,
    sameWall: false,
    samePart: false,
    sku: null,
    materials: {},
  });
});
