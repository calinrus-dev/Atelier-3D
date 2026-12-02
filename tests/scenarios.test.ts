import { describe, it, expect } from "vitest";
import { newProject, validateProject, identity } from "../packages/document";
import { defaultBudget } from "../packages/document/commercial";
import { budgetLines } from "../packages/export-core/budget";
import {
  captureScenario,
  restoreScenario,
  scenarioDocument,
} from "../packages/document/scenarios";
const fixture = () => {
  const d = newProject("Escenarios");
  const hash = "a".repeat(64);
  d.resources[hash] = { name: "sample.glb", bytes: 12 };
  d.nodes = [
    {
      id: "piece",
      parentId: null,
      name: "Sofá",
      asset: hash,
      path: "0",
      locked: false,
      matrix: identity(),
      visible: true,
      published: true,
      materials: {},
    },
  ];
  return d;
};
describe("full scene scenarios", () => {
  it("reopens frozen prices and currency; earlier proposals use the project settings", () => {
    const doc = fixture();
    doc.budget = { ...defaultBudget, currency: "GBP", tax: 20 };
    doc.nodes[0].commercial = { sku: "SOFA", unitPrice: 100 };
    const saved = captureScenario(doc, "Original");
    doc.snapshots.push(saved);
    doc.nodes[0].commercial.unitPrice = 200;
    doc.budget = { ...defaultBudget, currency: "EUR", tax: 10 };
    const reopened = validateProject(JSON.parse(JSON.stringify(doc)));
    const before = budgetLines(
      scenarioDocument(reopened, reopened.snapshots[0]),
    );
    expect([before.total, before.settings.currency]).toEqual([120, "GBP"]);
    expect(budgetLines(reopened).total).toBe(220);
    const legacy = { ...saved, budget: undefined };
    expect(
      budgetLines(scenarioDocument(reopened, legacy)).settings.currency,
    ).toBe("EUR");
  });
  it("freezes lights, variants, camera and geometry and restores without removing history", () => {
    const d = fixture();
    d.lighting = { background: "#334455", exposure: 1 };
    const saved = captureScenario(d, "Antes");
    d.snapshots.push(saved);
    d.nodes[0].name = "Después";
    d.lighting.background = "#eeeeee";
    d.camera.position[0] = 90;
    const restored = restoreScenario(d, saved);
    expect(restored.nodes[0].name).toBe("Sofá");
    expect(restored.lighting?.background).toBe("#334455");
    expect(restored.camera.position[0]).toBe(8);
    expect(restored.snapshots).toHaveLength(1);
    expect(d.nodes[0].name).toBe("Después");
  });
  it("validates snapshot hierarchy and resource references, even if main scene is valid", () => {
    const d = fixture();
    const s = captureScenario(d, "Antes");
    d.snapshots.push(s);
    s.nodes[0].parentId = "missing";
    expect(() => validateProject(d)).toThrow("Padre inexistente");
  });
  it("opens legacy snapshots after later object and option deletion", () => {
    const d = fixture();
    d.snapshots = [
      {
        id: "legacy",
        label: "Legacy",
        created: "2026",
        nodes: structuredClone(d.nodes),
        selections: {},
      },
    ];
    d.nodes = [];
    expect(scenarioDocument(d, d.snapshots[0]).nodes).toHaveLength(1);
  });
  it("rejects duplicate scenario ids and captures independent resources", () => {
    const d = fixture();
    const s = captureScenario(d, "Antes");
    d.resources["a".repeat(64)].name = "changed";
    expect(s.resources?.["a".repeat(64)].name).toBe("sample.glb");
    d.snapshots = [s, s];
    expect(() => validateProject(d)).toThrow("escenario duplicados");
  });
});
