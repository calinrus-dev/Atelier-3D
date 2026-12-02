import { describe, expect, it } from "vitest";
import {
  defaultRoom,
  identity,
  newProject,
  validateProject,
  type SceneNode,
} from "../packages/document";
import { defaultBudget } from "../packages/document/commercial";
import {
  captureScenario,
  scenarioDocument,
} from "../packages/document/scenarios";
import { budgetLines } from "../packages/export-core/budget";
import {
  compareProposals,
  summarizeProposal,
} from "../packages/export-core/proposal-analysis";

const hash = "a".repeat(64);
function node(
  id: string,
  name: string,
  parentId: string | null = null,
): SceneNode {
  return {
    id,
    name,
    parentId,
    asset: hash,
    path: "",
    matrix: identity(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
  };
}
function fixture() {
  const doc = newProject("Estudio");
  doc.resources[hash] = { name: "INTERNAL-RESOURCE", bytes: 12 };
  doc.budget = {
    ...defaultBudget,
    tax: 21,
    floorRate: 1,
    notes: "INTERNAL-NOTE",
    reference: "INTERNAL-REF",
  };
  const a = node("a", "Estancia"),
    b = node("b", "Estancia");
  a.roomConfig = { ...defaultRoom, width: 5.005, depth: 1 };
  b.roomConfig = { ...a.roomConfig };
  const table = node("INTERNAL-NODE", "Mesa", "a");
  table.commercial = {
    sku: "INTERNAL-SKU",
    manufacturer: "INTERNAL-MFR",
    url: "https://private.example",
    unitPrice: 10,
  };
  table.materials["0"] = {
    supply: {
      sku: "INTERNAL-FINISH",
      manufacturer: "INTERNAL-MFR",
      unit: "m²",
      quantity: 1.75,
      unitPrice: null,
    },
  };
  const other = node("z", "Mesa", "b");
  other.commercial = { unitPrice: 0 };
  doc.nodes = [a, b, table, other];
  return doc;
}

describe("consultas comerciales por estancia", () => {
  it("usa importes y condiciones de cada captura; una partida pendiente sigue siendo distinta de cero y de una ausencia", () => {
    const doc = fixture();
    const first = captureScenario(doc, "Loft");
    const table = doc.nodes[2];
    table.commercial!.unitPrice = 20;
    table.materials["0"].supply!.unitPrice = 4;
    doc.budget!.tax = 10;
    const next = captureScenario(doc, "Loft");
    doc.snapshots = [first, next];
    doc.budget!.tax = 50;
    table.commercial!.unitPrice = 100;
    const reopened = validateProject(JSON.parse(JSON.stringify(doc)));
    const result = compareProposals(reopened, first.id, next.id);
    expect(result.left).toMatchObject({
      budgetSource: "scenario",
      label: "Loft",
      subtotal: 20.01,
      tax: 4.2,
      total: 24.21,
      unpriced: 1,
    });
    expect(result.right).toMatchObject({
      budgetSource: "scenario",
      label: "Loft",
      subtotal: 37.01,
      tax: 3.7,
      total: 40.71,
      unpriced: 0,
    });
    expect(result.delta).toMatchObject({
      subtotal: 17,
      tax: -0.5,
      total: 16.5,
      unpriced: -1,
    });
    expect(result.lines.items).toHaveLength(2);
    expect(
      result.lines.items.find((row) => row.right?.kind === "piece"),
    ).toMatchObject({
      roomId: "a",
      left: { total: 10 },
      right: { total: 20 },
      delta: 10,
    });
    expect(
      result.lines.items.find((row) => row.right?.kind === "supply"),
    ).toMatchObject({
      roomId: "a",
      left: { total: null },
      right: { total: 7, quantity: 1.75 },
      delta: null,
      pricedSubtotalDelta: 7,
    });
    const actual = summarizeProposal(reopened, null);
    expect(actual).toMatchObject({
      budgetSource: "project",
      taxRate: 50,
      subtotal: 117.01,
    });
    for (const data of [actual, result]) {
      expect(JSON.stringify(data)).not.toMatch(/INTERNAL|private\.example/);
    }
    expect(
      summarizeProposal(reopened, first.id, { roomId: "b" }).lines.items,
    ).toContainEqual(
      expect.objectContaining({ kind: "piece", total: 0, unitPrice: 0 }),
    );
  });

  it("cuadra cada céntimo de tarifas y precios fraccionarios por estancia con el presupuesto canónico", () => {
    const doc = fixture();
    doc.nodes[2].commercial!.unitPrice = 1.005;
    doc.nodes[3].commercial!.unitPrice = 1.005;
    const data = summarizeProposal(doc, null),
      quote = budgetLines(doc);
    expect(data.total).toBe(quote.total);
    for (const room of data.rooms.items) {
      const costs = data.lines.items.filter((line) => line.roomId === room.id);
      expect(
        costs.reduce(
          (sum, line) => sum + Math.round((line.total ?? 0) * 100),
          0,
        ),
      ).toBe(Math.round(room.subtotal * 100));
    }
    expect(
      data.lines.items
        .filter((line) => line.kind === "floor")
        .map((line) => line.total)
        .sort(),
    ).toEqual([5, 5.01]);
    expect(
      data.rooms.items.reduce(
        (sum, r) => sum + Math.round(r.subtotal * 100),
        0,
      ),
    ).toBe(Math.round(data.subtotal * 100));
  });

  it("identifica cambios de estancia sin emparejar por nombres, pagina y mantiene las monedas y los históricos separados", () => {
    const doc = fixture(),
      old = captureScenario(doc, "Origen");
    doc.snapshots.push(old);
    doc.nodes[2].parentId = "b";
    doc.nodes[2].name = "Mesa trasladada";
    const result = compareProposals(doc, old.id, null);
    expect(result.lines.total).toBe(4);
    expect(
      result.lines.items
        .filter((r) => r.left?.kind === "piece" || r.right?.kind === "piece")
        .map((r) => [r.roomId, r.status, r.delta]),
    ).toEqual([
      ["a", "removed", -10],
      ["b", "added", 10],
    ]);
    expect(
      compareProposals(doc, old.id, null, { roomId: "a", limit: 1 }),
    ).toMatchObject({
      rooms: { total: 2, nextOffset: 1 },
      lines: { total: 2, nextOffset: 1, items: [{ roomId: "a" }] },
    });
    expect(
      compareProposals(doc, old.id, null, {
        roomId: "a",
        offset: 1,
        roomOffset: 1,
        limit: 1,
      }),
    ).toMatchObject({
      rooms: { nextOffset: null, items: [{ id: "b" }] },
      lines: { nextOffset: null, items: [{ roomId: "a" }] },
    });
    doc.budget!.currency = "GBP";
    const mixed = compareProposals(doc, old.id, null);
    expect(mixed).toMatchObject({
      sameCurrency: false,
      left: { currency: "EUR" },
      right: { currency: "GBP" },
      delta: { total: null, tax: null, subtotal: null },
    });
    expect(mixed.lines.items.every((r) => r.delta === null)).toBe(true);
    expect(mixed.lines.items.every((r) => r.pricedSubtotalDelta === null)).toBe(
      true,
    );
    expect(mixed.rooms.items.every((r) => r.delta === null)).toBe(true);
    const legacy = { ...old, id: "legacy", budget: undefined };
    doc.snapshots.push(legacy);
    expect(summarizeProposal(doc, legacy.id)).toMatchObject({
      budgetSource: "inherited",
      currency: "GBP",
      total: budgetLines(scenarioDocument(doc, legacy)).total,
    });
    expect(() => compareProposals(doc, "missing", null)).toThrow(/propuesta/);
    expect(() => summarizeProposal(doc, null, { roomId: "missing" })).toThrow(
      /estancia/,
    );
    expect(() => summarizeProposal(doc, null, { limit: 51 })).toThrow(
      /Paginación/,
    );
  });
});
