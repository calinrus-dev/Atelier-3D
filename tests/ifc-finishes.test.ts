import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import {
  BoxGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  Texture,
  Vector3,
} from "three";
import {
  materialSchema,
  newProject,
  defaultRoom,
  identity,
  validateProject,
  type SceneNode,
} from "../packages/document";
import { defaultBudget } from "../packages/document/commercial";
import { bakeInput } from "../packages/document/bake";
import { setMaterialFinish } from "../packages/document/material-commands";
import { budgetLines } from "../packages/export-core/budget";
import { budgetPDF } from "../packages/export-core/budget-pdf";
import { quantitiesCSV } from "../packages/export-core/quantities";
import { applySurface } from "../packages/scene-core/surfaces";
import { sceneBuildKey } from "../packages/scene-core";
import {
  isIFCSurface,
  projectIFCGeometry,
} from "../packages/scene-core/ifc-material-uv";
import { applyTextureMaps } from "../packages/scene-core/material-textures";

it("proyecta cada cara IFC a escala métrica, incluso con muros oblicuos y escalados", () => {
  const building = new Group();
  building.userData.sourceInfo = { format: "ifc" };
  building.position.set(108, 40, -211);
  building.rotation.y = Math.PI / 3;
  building.scale.set(2, 1, 0.9);
  const source = new BoxGeometry(3, 2, 0.3);
  source.deleteAttribute("uv");
  const mesh = new Mesh(source, new MeshStandardMaterial());
  building.add(mesh);
  mesh.rotation.y = 0.19;
  building.updateMatrixWorld(true);
  expect(isIFCSurface(mesh)).toBe(true);
  const projected = projectIFCGeometry(mesh);
  const p = projected.getAttribute("position"),
    uv = projected.getAttribute("uv");
  for (let i = 0; i < p.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = i + j,
        b = i + ((j + 1) % 3);
      const metres = new Vector3()
        .fromBufferAttribute(p, a)
        .applyMatrix4(mesh.matrixWorld)
        .distanceTo(
          new Vector3()
            .fromBufferAttribute(p, b)
            .applyMatrix4(mesh.matrixWorld),
        );
      expect(
        Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b)),
      ).toBeCloseTo(metres, 5);
    }
  }
  expect(source.hasAttribute("uv")).toBe(false);
  projected.dispose();
  source.dispose();
  mesh.material.dispose();
});

it("cambiar solo giro o escala conserva la otra transformación del GLB y sus desplazamientos", async () => {
  for (const edit of [{ rotation: 90 }, { tileSize: 0.5 }]) {
    const source = new Texture();
    source.repeat.set(4, 2);
    source.offset.set(0.1, 0.2);
    source.rotation = 0.3;
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({ map: source }),
    );
    const owned: Texture[] = [];
    await applyTextureMaps(
      mesh,
      0,
      edit,
      async () => {
        throw Error("No se esperaba cargar otra textura");
      },
      owned,
    );
    const edited = mesh.material.map!;
    expect(edited.repeat.toArray()).toEqual(
      edit.rotation === undefined ? [2, 2] : [4, 2],
    );
    expect(edited.rotation).toBeCloseTo(
      edit.rotation === undefined ? 0.3 : Math.PI / 2,
    );
    expect(edited.offset.toArray()).toEqual([0.1, 0.2]);
    expect(source.repeat.toArray()).toEqual([4, 2]);
    expect(source.rotation).toBe(0.3);
    owned.forEach((map) => map.dispose());
    source.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

it("valida los rangos de tejido y cepillado en el documento", () => {
  expect(materialSchema.safeParse({ anisotropy: 2 }).success).toBe(false);
  expect(
    materialSchema.safeParse({ anisotropyRotationDegrees: -1 }).success,
  ).toBe(false);
  expect(materialSchema.safeParse({ sheenRoughness: 1.01 }).success).toBe(
    false,
  );
  expect(materialSchema.safeParse({ sheenColor: "gris" }).success).toBe(false);
});

it("presupuesta el suministro manual en su estancia, conserva las cantidades por instancia y excluye partidas sin precio", async () => {
  const doc = newProject("Reforma");
  const asset = "a".repeat(64);
  doc.resources[asset] = { name: "test.glb", bytes: 42 };
  const node = (
    id: string,
    path: string,
    parentId: string | null,
  ): SceneNode => ({
    id,
    path,
    parentId,
    asset,
    name: id,
    matrix: identity(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
  });
  const room = node("salon", "", null);
  room.name = "Salón";
  room.roomConfig = { ...defaultRoom, width: 4, depth: 3 };
  doc.budget = { ...defaultBudget, floorRate: 10 };
  const a = node("A", "0", room.id),
    b = node("B", "0", room.id);
  doc.nodes.push(room, a, b);
  const originalBake = bakeInput(doc),
    originalScene = sceneBuildKey(doc);
  const supply = {
    sku: "BAL-01",
    manufacturer: "Taller",
    unit: "m²" as const,
    quantity: 3.125,
    unitPrice: 12.64,
  };
  setMaterialFinish(doc, a.id, 0, { supply }, "instances");
  setMaterialFinish(
    doc,
    b.id,
    0,
    { supply: { ...supply, unitPrice: null } },
    "surface",
  );
  expect(bakeInput(doc)).toBe(originalBake);
  expect(sceneBuildKey(doc)).toBe(originalScene);
  const reopened = validateProject(JSON.parse(JSON.stringify(doc)));
  const budget = budgetLines(reopened);
  expect(budget.unpriced).toBe(1);
  expect(budget.subtotal).toBe(159.5);
  expect(budget.rooms.find((r) => r.id === room.id)).toMatchObject({
    subtotal: 159.5,
    unpriced: 1,
  });
  const supplies = budget.lines.filter((l) => l.kind === "supply");
  expect(supplies.map((l) => l.total)).toEqual([39.5, null]);
  const csv = new TextDecoder().decode(quantitiesCSV(reopened));
  expect(csv).toContain('"Suministro de acabado","Salón"');
  expect(csv).toContain('"3.125","m²","12.64","39.5","BAL-01","Taller"');
  b.visible = false;
  expect(budgetLines(doc).unpriced).toBe(0);
  setMaterialFinish(
    doc,
    a.id,
    0,
    { supply: { ...supply, include: false } },
    "surface",
  );
  expect(budgetLines(doc).subtotal).toBe(120);
  expect(a.materials[0].supply?.sku).toBe("BAL-01");
  const font = Uint8Array.from(
    await readFile("public/fonts/NotoSans.ttf"),
  ).buffer;
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: await budgetPDF(reopened, new Uint8Array(), font),
  });
  try {
    const pdf = await task.promise;
    const { items } = await (await pdf.getPage(1)).getTextContent();
    const text = items.map((item) => ("str" in item ? item.str : "")).join(" ");
    expect(text).toContain("BAL-01");
    expect(text).toContain("Taller");
    expect(text).toContain("3.125 m²");
    expect(text).toContain("Sin precio");
  } finally {
    await task.destroy();
  }
});

it("la junta de 6 mm ocupa el doble del patrón que la junta de 3 mm a igual paso", () => {
  const widths: number[] = [];
  for (const groutMillimetres of [0, 3, 6]) {
    const material = new MeshStandardMaterial(),
      owned: Texture[] = [];
    applySurface(
      material,
      "tiles",
      { tileSize: 0.512, groutMillimetres },
      owned,
    );
    const texture = material.map as DataTexture;
    const pixels = texture.image.data as Uint8Array;
    const row = 20 * texture.image.width;
    let columns = 0;
    for (let x = 0; x < texture.image.width; x++)
      if (pixels[4 * (row + x)] < 160) columns++;
    widths.push(columns);
    owned.forEach((m) => m.dispose());
    material.dispose();
  }
  expect(widths).toEqual([0, 3, 6]);
});
