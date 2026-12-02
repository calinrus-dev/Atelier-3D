import { expect, test } from "@playwright/test";

test("prepara una estancia amueblada editable y conserva la revisión al rechazar un lote", async ({
  page,
}) => {
  const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
  await page.goto(
    (process.env.ATELIER_TEST_URL ?? "http://127.0.0.1:1420") + "/qa.html",
  );
  const result = await page.evaluate(async (root) => {
    const { inspectSceneTools }: typeof import("./scene-tools-browser") =
      await import(root + "tests/scene-tools-browser.ts");
    return inspectSceneTools();
  }, root);
  expect(result.unmodified).toBe(true);
  expect(result.changes).toBe(13);
  expect(result.templateFurnished).toBe(true);
  expect(result.tintedMeshCount).toBe(1);
  expect(result.hashCount).toBe(2);
  expect(result.countAfterDelete).toBe(1);
  expect(result.tables).toEqual(["Mesa", "Mesa auxiliar"]);
  expect(result.second).toEqual([1.5, 0, 0]);
  expect(result.lighting).toMatchObject({
    name: "Lectura",
    kelvin: 3200,
    lumens: 1200,
  });
  expect(result.views).toEqual([{ name: "Entrada", belongs: true, fov: 45 }]);
  expect(result.environment).toBe("evening");
  expect(result.proposal).toBe("Opción cálida");
  expect(result.info).toMatchObject({
    materials: [{ edit: { surface: "tiles", groutMillimetres: 3 } }],
  });
  expect(result.children).toMatchObject({ nextOffset: 1 });
  expect(result.catalog).toMatchObject({
    items: [{ id: "kenney-tableCoffee" }],
  });
  expect(result.collision).toMatch(/solap/);
  expect(result.outside).toMatch(/Límite/);
  expect(result.locked).toMatch(/bloqueado/);
  expect(result.stale).toMatch(/revisión/);
  expect(result.alias).toMatch(/Referencia de lote/);
});
