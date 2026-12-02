import { readFile } from "node:fs/promises";
import { Matrix4 } from "three";
import { expect, it } from "vitest";
import {
  defaultRoom,
  identity,
  newProject,
  validateProject,
  type SceneNode,
} from "../packages/document";
import {
  applyMeasurementEdit,
  dimensionLine,
  publishedMeasurements,
  resolveMeasurements,
} from "../packages/document/dimensions";
import { editDocument } from "../apps/desktop/src/document-edit";
import {
  captureScenario,
  scenarioDocument,
} from "../packages/document/scenarios";
import { technicalPDF } from "../packages/export-core/technical-pdf";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
const hash = "a".repeat(64);
const node = (id: string, parentId: string | null = null): SceneNode => ({
  id,
  parentId,
  name: id,
  asset: hash,
  path: "",
  matrix: identity(),
  visible: true,
  published: true,
  locked: false,
  materials: {},
});
function fixture() {
  const doc = newProject("Plano de prueba");
  const ground = node("baja"),
    up = node("alta");
  ground.roomConfig = { ...defaultRoom };
  up.roomConfig = { ...defaultRoom };
  up.matrix[13] = 3;
  doc.levels = [
    { id: "l0", name: "Baja", elevation: 0 },
    { id: "l1", name: "Alta", elevation: 3 },
  ];
  ground.levelId = "l0";
  up.levelId = "l1";
  const parent = node("giro", up.id);
  parent.matrix = new Matrix4()
    .makeRotationY(Math.PI / 2)
    .setPosition(1, 0, 1)
    .toArray();
  const item = node("pieza", parent.id);
  doc.nodes = [ground, up, parent, item];
  doc.resources[hash] = { name: "fixture", bytes: 1 };
  return doc;
}
it("resolves a point in rotated parent coordinates, scales with its node and projects only XZ on the owning floor", () => {
  const doc = fixture();
  const id = applyMeasurementEdit(doc, {
    action: "insert",
    a: { point: [0, 0, 0], nodeId: "alta" },
    b: { point: [1, 1, 0], nodeId: "pieza" },
    name: "Paso",
    unit: "mm",
    projection: "plan",
    offset: 0.25,
  });
  const [dimension] = resolveMeasurements(doc);
  expect(dimension).toMatchObject({
    id,
    levelId: "l1",
    elevation: 3,
    status: "ok",
    label: "1000 mm",
    a: [0, 3, 0],
    b: [1, 4, 0],
  });
  expect(dimensionLine(dimension, dimension.elevation).start.toArray()).toEqual(
    [0, 3, 0.25],
  );
  doc.snapshots = [captureScenario(doc, "Antes")];
  const changed = editDocument(doc, (d) => {
    d.nodes.find((n) => n.id === "pieza")!.matrix[0] = 2;
  });
  expect(resolveMeasurements(changed)[0].length).toBeCloseTo(Math.SQRT2);
  expect(
    resolveMeasurements(scenarioDocument(changed, changed.snapshots![0]))[0]
      .label,
  ).toBe("1000 mm");
  const reopened = validateProject(JSON.parse(JSON.stringify(changed)));
  expect(reopened.measurements![0].b[2]).toBeCloseTo(-1);
  applyMeasurementEdit(reopened, {
    action: "update",
    id,
    projection: "spatial",
    unit: "cm",
  });
  expect(resolveMeasurements(reopened)[0].label).toBe("173.2 cm");
});
it("flags a lost reference without printing a stale value and can bind to a replacement explicitly", () => {
  const doc = fixture();
  const id = applyMeasurementEdit(doc, {
    action: "insert",
    a: { point: [0, 0, 0] },
    b: { point: [2, 0, 0], nodeId: "pieza" },
    projection: "plan",
  });
  const hidden = new Set(
    doc.nodes.filter((n) => n.id !== "pieza").map((n) => n.id),
  );
  expect(publishedMeasurements(doc, hidden)).toEqual([]);
  doc.nodes = doc.nodes.filter((n) => n.id !== "pieza");
  const reopened = validateProject(JSON.parse(JSON.stringify(doc)));
  expect(resolveMeasurements(reopened)[0].status).toBe("missing");
  expect(
    publishedMeasurements(reopened, new Set(reopened.nodes.map((n) => n.id))),
  ).toEqual([]);
  applyMeasurementEdit(reopened, {
    action: "update",
    id,
    b: { point: [2, 0, 0], nodeId: "alta" },
  });
  expect(resolveMeasurements(reopened)[0]).toMatchObject({
    status: "ok",
    length: 2,
  });
});
it("preserves old fixed measurements and rejects invalid links, zero spans and ambiguous floor plans atomically", () => {
  const doc = fixture();
  doc.measurements = [
    {
      id: "fixed",
      name: "Original",
      visible: true,
      a: [0, 0, 0],
      b: [0, 3, 4],
    },
  ];
  expect(resolveMeasurements(validateProject(doc))[0].label).toBe("5.000 m");
  const before = JSON.stringify(doc.measurements);
  const a = { point: [1, 0, 0] as [number, number, number], nodeId: "baja" },
    b = { point: [3, 0, 0] as [number, number, number], nodeId: "alta" };
  expect(() =>
    applyMeasurementEdit(doc, { action: "insert", a, b, projection: "plan" }),
  ).toThrow(/plantas distintas/);
  expect(() =>
    applyMeasurementEdit(doc, {
      action: "insert",
      a,
      b: a,
      projection: "plan",
    }),
  ).toThrow(/separados/);
  expect(() =>
    applyMeasurementEdit(doc, {
      action: "insert",
      a,
      b: { ...b, nodeId: "ausente" },
    }),
  ).toThrow(/referencia/);
  expect(JSON.stringify(doc.measurements)).toBe(before);
  applyMeasurementEdit(doc, {
    action: "insert",
    a,
    b,
    projection: "plan",
    levelId: "l0",
  });
  expect(resolveMeasurements(doc)[1]).toMatchObject({
    length: 2,
    levelId: "l0",
  });
});
it("prints the live millimetre label on its own storey, including a dimension above the old one-metre cutoff", async () => {
  const doc = fixture();
  applyMeasurementEdit(doc, {
    action: "insert",
    name: "Alineación",
    a: { point: [0, 1.8, 0], nodeId: "alta" },
    b: { point: [1, 1.9, 0], nodeId: "pieza" },
    projection: "plan",
    unit: "mm",
    offset: 0.3,
  });
  doc.nodes.find((n) => n.id === "pieza")!.matrix[0] = 2;
  const font = await readFile("public/fonts/NotoSans.ttf");
  const bytes = await technicalPDF(
    doc,
    { scale: 50, paper: "A4" },
    new Uint8Array(font).buffer,
  );
  const task = getDocument({ data: new Uint8Array(bytes) });
  const pdf = await task.promise;
  try {
    const text = async (page: number) =>
      (await (await pdf.getPage(page)).getTextContent()).items
        .map((v) => ("str" in v ? v.str : ""))
        .join(" ");
    expect(await text(1)).not.toContain("Alineación");
    expect(await text(2)).toContain("Alineación · 1414 mm");
  } finally {
    await task.destroy();
  }
});
