import { expect, it } from "vitest";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import {
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  BoxGeometry,
  DataTexture,
  type Texture,
} from "three";
import {
  newProject,
  identity,
  defaultRoom,
  validateProject,
  type SceneNode,
} from "../packages/document";
import {
  roomQuantities,
  quantitiesCSV,
} from "../packages/export-core/quantities";
import { technicalPDF } from "../packages/export-core/technical-pdf";
import {
  updateReference,
  referencePose,
} from "../packages/document/plan-reference";
import { setMaterialFinish } from "../packages/document/material-commands";
import { editDocument } from "../apps/desktop/src/document-edit";
import { applyTextureMaps } from "../packages/scene-core/material-textures";
const hash = "a".repeat(64);
const node = (id: string): SceneNode => ({
  id,
  parentId: null,
  name: id,
  asset: hash,
  path: "0",
  matrix: identity(),
  visible: true,
  published: true,
  locked: false,
  materials: {},
});
function room() {
  const doc = newProject("Planos de prueba"),
    n = node("room");
  n.roomConfig = {
    ...defaultRoom,
    width: 6,
    depth: 4,
    openings: [
      {
        id: "door",
        wall: "north",
        kind: "door",
        offset: 1,
        width: 1,
        height: 2,
        sill: 0,
        frame: false,
        glass: false,
      },
    ],
    slabOpenings: [
      { id: "a", x: -1, z: -1, width: 2, depth: 2, surface: "floor" },
      { id: "b", x: 0, z: -1, width: 2, depth: 2, surface: "floor" },
    ],
  };
  doc.nodes = [n];
  doc.resources[hash] = { name: "room.glb", bytes: 1 };
  return doc;
}
it("calcula superficies netas con huecos solapados una sola vez y escala mundial", () => {
  const doc = room();
  let q = roomQuantities(doc)[0];
  expect(q.floorGross).toBe(24);
  expect(q.floorNet).toBe(18);
  expect(q.wallsGross).toBeCloseTo(54);
  expect(q.wallsNet).toBeCloseTo(52);
  doc.nodes[0].matrix = new Matrix4().makeScale(2, 1, 1).toArray();
  q = roomQuantities(doc)[0];
  expect(q.floorNet).toBe(36);
  expect(q.wallsGross).toBeCloseTo(86.4);
  expect(q.wallsNet).toBeCloseTo(82.4);
});
it("CSV conserva precios desconocidos y neutraliza fórmulas en nombres", () => {
  const doc = room(),
    piece = node("piece");
  piece.name = '=HYPERLINK("bad")';
  piece.catalogId = "sku";
  doc.nodes.push(piece);
  const text = new TextDecoder().decode(quantitiesCSV(doc));
  expect(text).toContain('"\'=HYPERLINK(""bad"")"');
  expect(text).toContain('"ud","",""');
});
it("genera PDF vectorial A3 a escala y páginas adicionales sin reajustar el dibujo", async () => {
  const doc = room(),
    font = await readFile("public/fonts/NotoSans.ttf");
  const bytes = await technicalPDF(
    doc,
    { scale: 50, paper: "A3" },
    font.buffer.slice(font.byteOffset, font.byteOffset + font.byteLength),
  );
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo((420 * 72) / 25.4);
  expect(pdf.getTitle()).toContain("1:50");
  await mkdir("test-results", { recursive: true });
  await writeFile("test-results/technical-plan.pdf", bytes);
  doc.nodes[0].roomConfig!.width = 50;
  const tiled = await technicalPDF(
    doc,
    { scale: 50, paper: "A3" },
    font.buffer.slice(font.byteOffset, font.byteOffset + font.byteLength),
  );
  expect((await PDFDocument.load(tiled)).getPageCount()).toBeGreaterThan(3);
});
it("recalibra la referencia sin redimensionar las paredes y persiste sus ajustes", () => {
  const doc = room(),
    ref = node("plan");
  ref.referenceImage = true;
  ref.referenceSettings = {
    widthPixels: 1000,
    heightPixels: 500,
    metresPerPixel: 0.01,
    referenceMetres: 4,
    opacity: 0.65,
  };
  doc.nodes.push(ref);
  const original = JSON.stringify(doc.nodes[0]);
  updateReference(doc, "plan", {
    metres: 8,
    x: 3,
    z: -1,
    degrees: 30,
    opacity: 0.3,
  });
  const reopened = validateProject(JSON.parse(JSON.stringify(doc)));
  expect(referencePose(reopened.nodes[1]).scale.x).toBeCloseTo(2);
  expect(referencePose(reopened.nodes[1]).degrees).toBeCloseTo(30);
  expect(reopened.nodes[1].referenceSettings?.metresPerPixel).toBeCloseTo(0.02);
  expect(JSON.stringify(doc.nodes[0])).toBe(original);
  expect(() => updateReference(doc, "plan", { metres: 150 })).toThrow("200 m");
});
it("editar un acabado respeta alcance, undo por documento y referencias de texturas", () => {
  const doc = room(),
    a = node("a"),
    b = node("b"),
    c = node("c");
  c.path = "1";
  doc.nodes.push(a, b, c);
  const changed = editDocument(doc, (d) => {
    setMaterialFinish(d, "a", 0, { color: "#112233" }, "instances");
  });
  expect(changed.nodes[1].materials["0"].color).toBe("#112233");
  expect(changed.nodes[2].materials["0"].color).toBe("#112233");
  expect(changed.nodes[3].materials).toEqual({});
  expect(doc.nodes[1].materials).toEqual({});
  expect(() =>
    editDocument(doc, (d) => {
      setMaterialFinish(
        d,
        "a",
        0,
        { maps: { color: "b".repeat(64) } },
        "surface",
      );
    }),
  ).toThrow("textura");
});
it("rota y escala las texturas originales sin modificar las de otras instancias", async () => {
  const source = new DataTexture(),
    material = new MeshStandardMaterial({ map: source }),
    mesh = new Mesh(new BoxGeometry(), material),
    owned: Texture[] = [];
  await applyTextureMaps(
    mesh,
    0,
    { tileSize: 0.6, rotation: 90 },
    async () => new ArrayBuffer(0),
    owned,
  );
  expect(material.map).not.toBe(source);
  expect(material.map!.repeat.x).toBeCloseTo(1 / 0.6);
  expect(material.map!.rotation).toBeCloseTo(Math.PI / 2);
  expect(source.repeat.x).toBe(1);
  owned.forEach((t) => t.dispose());
  source.dispose();
  material.dispose();
  mesh.geometry.dispose();
});
