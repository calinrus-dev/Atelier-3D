import { expect, it } from "vitest";
import { identity, newProject, validateProject } from "../packages/document";
import { defaultBudget } from "../packages/document/commercial";
import { captureScenario } from "../packages/document/scenarios";
import {
  chooseQuote,
  contentHash,
  readPublishedOffer,
} from "../packages/document/client-choice";
import {
  applyClientScenario,
  importClientChoice,
  makeClientOffer,
  quoteDocument,
  quoteTerms,
  rememberOffer,
  reviewChoice,
  scenarioForPublication,
} from "../packages/export-core/client-offer";

async function fixture() {
  const project = newProject("Reforma");
  const asset = "a".repeat(64);
  project.resources[asset] = { name: "sillas.glb", bytes: 128 };
  project.nodes = ["visible", "privado"].map((id) => ({
    id,
    name: id,
    path: id === "visible" ? "0" : "1",
    asset,
    parentId: null,
    matrix: identity(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
    commercial: { sku: id, unitPrice: id === "visible" ? 100 : 999 },
  }));
  project.budget = {
    ...defaultBudget,
    currency: "EUR",
    tax: 21,
    notes: "Nota interna",
  };
  const scenario = captureScenario(project, "Roble");
  project.snapshots = [scenario];
  // The author marks an object private after saving the proposal.
  project.nodes[1].published = false;
  const scoped = quoteDocument(scenarioForPublication(project, scenario));
  const publicScene = newProject("Reforma");
  publicScene.id = project.id;
  const shown = {
    ...scenario,
    budget: undefined,
    nodes: scoped.nodes.map((n) => ({ ...n, commercial: undefined })),
  };
  publicScene.resources = project.resources;
  publicScene.snapshots = [shown];
  const persistedScene = validateProject(
    JSON.parse(JSON.stringify(publicScene)),
  );
  const quote = {
    ...(await quoteTerms(scoped, scenario.id, scenario.label)),
    sceneHash: await contentHash(persistedScene.snapshots[0]),
  };
  const offer = await makeClientOffer(project.id, "Taller", [quote]);
  return {
    project,
    offer,
    quote,
    choice: chooseQuote(offer, quote),
    publicScene: persistedScene,
  };
}

it("publica únicamente el precio del contenido visible al cliente y verifica la escena congelada", async () => {
  const { offer, quote, publicScene } = await fixture();
  expect(quote.total).toBe(121);
  expect(quote.currency).toBe("EUR");
  expect(JSON.stringify(offer)).not.toMatch(/Nota interna|privado/);
  expect(await readPublishedOffer(publicScene, undefined)).toBeUndefined();
  expect(await readPublishedOffer(publicScene, offer)).toEqual(offer);
  publicScene.snapshots[0].nodes[0].name = "Otra geometría";
  await expect(readPublishedOffer(publicScene, offer)).rejects.toThrow(
    /revisión/,
  );
});

it("acepta una elección tras guardar y reabrir el proyecto y conserva el precio presentado", async () => {
  const { project, offer, choice } = await fixture();
  rememberOffer(project, offer);
  rememberOffer(project, offer);
  expect(project.issuedProposals).toHaveLength(1);
  const reopened = validateProject(JSON.parse(JSON.stringify(project)));
  const accepted = await reviewChoice(reopened, choice);
  reopened.clientDecision = accepted.choice;
  expect(
    validateProject(JSON.parse(JSON.stringify(reopened))).clientDecision,
  ).toEqual(choice);
  expect(accepted.scoped.nodes.map((n) => n.id)).toEqual(["visible"]);
  expect(accepted.scenario.label).toBe(choice.label);
  const applied = applyClientScenario(
    reopened,
    accepted.scenario,
    accepted.scoped,
  );
  expect(applied.nodes.find((n) => n.id === "privado")?.published).toBe(false);
  expect((await reviewChoice(applied, choice)).choice).toEqual(choice);
});

it("rechaza un comprobante ajeno, alterado, no emitido o con una propuesta desactualizada", async () => {
  const { project, offer, choice } = await fixture();
  await expect(reviewChoice(project, choice)).rejects.toThrow(/emitida/);
  rememberOffer(project, offer);
  for (const patch of [
    { total: 122 },
    { currency: "GBP" },
    { sceneHash: "2".repeat(64) },
    { projectId: "otro" },
    { scenarioId: "no-emitido" },
    { revision: "3".repeat(64) },
  ])
    await expect(
      reviewChoice(project, { ...choice, ...patch }),
    ).rejects.toThrow();
  project.snapshots[0].nodes[0].materials["0"] = { color: "#112233" };
  await expect(reviewChoice(project, choice)).rejects.toThrow(/cambiado/);
});

it("revalida las condiciones y el desglose aunque el total no cambie", async () => {
  const { project, offer, choice } = await fixture();
  rememberOffer(project, offer);
  const budget = project.snapshots[0].budget!;
  for (const patch of [
    { reference: "B-26" },
    { notes: "Otro plazo" },
    { floorRate: 20 },
    { wallRate: 25 },
  ]) {
    const changed = structuredClone(project);
    changed.snapshots[0].budget = { ...budget, ...patch };
    await expect(reviewChoice(changed, choice)).rejects.toThrow(/cambiado/);
  }
  const snapshot = project.snapshots[0];
  snapshot.budget = { ...budget, tax: 0 };
  snapshot.nodes[0].commercial!.unitPrice = 121;
  await expect(reviewChoice(project, choice)).rejects.toThrow(/cambiado/);
});

it("no registra la elección en otro proyecto que se abre mientras se lee el archivo", async () => {
  const { project, offer, choice } = await fixture();
  rememberOffer(project, offer);
  let release!: (json: string) => void;
  const text = new Promise<string>((resolve) => {
    release = resolve;
  });
  let current = project;
  const pending = importClientChoice(
    project,
    { size: 400, text: () => text },
    (edit) => edit(current),
  );
  current = newProject("Otro proyecto");
  release(JSON.stringify(choice));
  await expect(pending).rejects.toThrow(/proyecto cambió/i);
  expect(current.clientDecision).toBeUndefined();
  expect(project.clientDecision).toBeUndefined();
});
