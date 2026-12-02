import { publishedMeasurements } from "../document/dimensions";
import { t as uiText } from "../i18n";
import { publishedNodes, type Project } from "../document";
import {
  scenarioDocument,
  restoreScenario,
  type Scenario,
} from "../document/scenarios";
import {
  chooseQuote,
  clientChoiceSchema,
  clientOfferSchema,
  contentHash,
  type ClientOffer,
  type ClientQuote,
} from "../document/client-choice";
import { budgetLines } from "./budget";

/** Respect a later decision to make a previously published object private. */
export function scenarioForPublication(project: Project, scenario: Scenario) {
  const doc = scenarioDocument(project, scenario);
  const livePublic = new Set(publishedNodes(project).map((n) => n.id));
  const privateIds = new Set(
    project.nodes.filter((n) => !livePublic.has(n.id)).map((n) => n.id),
  );
  for (const n of doc.nodes) if (privateIds.has(n.id)) n.published = false;
  return doc;
}

export function quoteDocument(doc: Project): Project {
  const nodes = publishedNodes(doc);
  const ids = new Set(nodes.map((n) => n.id));
  const options = doc.options.filter((o) => o.published && ids.has(o.nodeId));
  const optionIds = new Set(options.map((o) => o.id));
  return {
    ...doc,
    nodes,
    options,
    selections: Object.fromEntries(
      Object.entries(doc.selections).filter(([id]) => optionIds.has(id)),
    ),
    views: doc.views?.filter(
      (v) => v.published && (!v.roomId || ids.has(v.roomId)),
    ),
    lights: doc.lights?.filter((l) => !l.roomId || ids.has(l.roomId)),
    measurements: publishedMeasurements(doc, ids),
    levels: doc.levels?.filter((l) => nodes.some((n) => n.levelId === l.id)),
    zones: doc.zones
      ?.map((z) => ({ ...z, roomIds: z.roomIds.filter((id) => ids.has(id)) }))
      .filter((z) => z.roomIds.length),
  };
}

export async function quoteTerms(
  doc: Project,
  scenarioId: string,
  label: string,
) {
  const { settings, lines, subtotal, tax, total, unpriced } = budgetLines(doc);
  const { currency } = settings;
  const sourceHash = await contentHash({
    scenarioId,
    label,
    currency,
    total,
    unpriced,
    settings,
    subtotal,
    tax,
    // Product names and room assignments are already in the authored nodes.
    // Generated line labels are translated at display time.
    lines: lines.map(
      ({ kind, sku, manufacturer, unit, quantity, price, total }) => ({
        kind,
        sku,
        manufacturer,
        unit,
        quantity,
        price,
        total,
      }),
    ),
    nodes: doc.nodes,
    options: doc.options,
    selections: doc.selections,
    levels: doc.levels,
    zones: doc.zones,
    views: doc.views,
    camera: doc.camera,
    lighting: doc.lighting,
    lights: doc.lights,
    measurements: doc.measurements,
    bake: doc.bake,
  });
  return { scenarioId, label, currency, total, unpriced, sourceHash };
}
export async function makeClientOffer(
  projectId: string,
  studio: string,
  quotes: ClientQuote[],
): Promise<ClientOffer> {
  const data = {
    version: 1 as const,
    projectId,
    studio: studio.trim(),
    quotes,
  };
  if (!data.studio || !quotes.length)
    throw Error(uiText("Indica el estudio y guarda al menos una propuesta."));
  return clientOfferSchema.parse({
    ...data,
    revision: await contentHash(data),
  });
}
export function rememberOffer(doc: Project, offer: ClientOffer) {
  if (doc.id !== offer.projectId)
    throw Error(uiText("El proyecto cambió durante la publicación."));
  if (!doc.issuedProposals?.some((o) => o.revision === offer.revision))
    (doc.issuedProposals ??= []).push(offer);
}
export function applyClientScenario(
  doc: Project,
  scenario: Scenario,
  scoped: Project,
) {
  const restored = restoreScenario(doc, scenario);
  const visibleToClient = new Set(scoped.nodes.map((n) => n.id));
  for (const n of restored.nodes)
    if (!visibleToClient.has(n.id)) n.published = false;
  return restored;
}

export async function reviewChoice(doc: Project, raw: unknown) {
  const receipt = clientChoiceSchema.safeParse(raw);
  if (!receipt.success)
    throw Error(uiText("El archivo no contiene una elección compatible."));
  const choice = receipt.data;
  const issued = doc.issuedProposals?.find(
    (o) => o.projectId === doc.id && o.revision === choice.revision,
  );
  if (choice.projectId !== doc.id || !issued)
    throw Error(
      uiText(
        "La elección no corresponde a una revisión emitida por este proyecto.",
      ),
    );
  const quote = issued.quotes.find((q) => q.scenarioId === choice.scenarioId);
  if (
    !quote ||
    (await contentHash(chooseQuote(issued, quote))) !==
      (await contentHash(choice))
  )
    throw Error(
      uiText("Los datos de la elección no coinciden con la revisión emitida."),
    );
  const scenario = doc.snapshots.find((s) => s.id === choice.scenarioId);
  if (!scenario)
    throw Error(uiText("La propuesta elegida ya no está en este proyecto."));
  const scoped = quoteDocument(scenarioForPublication(doc, scenario));
  const current = await quoteTerms(scoped, scenario.id, scenario.label);
  if (current.sourceHash !== quote.sourceHash)
    throw Error(
      uiText(
        "La propuesta ha cambiado desde la publicación. Exporta una nueva revisión.",
      ),
    );
  return { choice, scenario, scoped, studio: issued.studio };
}
export async function importClientChoice(
  doc: Project,
  file: Pick<File, "size" | "text">,
  commit: (edit: (d: Project) => void) => void,
) {
  if (file.size > 16384)
    throw Error(uiText("El archivo no contiene una elección compatible."));
  const { choice } = await reviewChoice(doc, JSON.parse(await file.text()));
  commit((current) => {
    if (current.id !== doc.id || current.modified !== doc.modified)
      throw Error(
        uiText(
          "El proyecto cambió durante la revisión. Vuelve a comparar el archivo.",
        ),
      );
    current.clientDecision = choice;
  });
}
