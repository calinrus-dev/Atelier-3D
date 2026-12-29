import { t as uiText } from "../i18n";
import { cloneData } from "./clone";
import { defaultBudget } from "./commercial";
import { validateFilmEvent } from "./film";
import { LIMITS } from "./format";
import { checkProject, scenarioDeltaSchema, type Project } from "./index";
import { APP_VERSION } from "./version";

export type Scenario = Project["snapshots"][number];
export function captureScenario(doc: Project, label: string): Scenario {
  const name = label.trim().slice(0, 80);
  if (!name) throw Error(uiText("Escribe un nombre para el escenario."));
  return cloneData({
    id: crypto.randomUUID(),
    label: name,
    created: new Date().toISOString(),
    budget: doc.budget ?? defaultBudget,
    nodes: doc.nodes,
    bake: doc.bake,
    levels: doc.levels,
    zones: doc.zones,
    selections: doc.selections,
    options: doc.options,
    resources: doc.resources,
    lighting: doc.lighting,
    lights: doc.lights ?? [],
    camera: doc.camera,
    measurements: doc.measurements ?? [],
  });
}
export function scenarioDocument(doc: Project, scenario: Scenario): Project {
  const ids = new Set(scenario.nodes.map((n) => n.id));
  return checkProject({
    ...doc,
    budget: scenario.budget ?? doc.budget,
    nodes: scenario.nodes,
    bake: scenario.bake,
    levels: scenario.levels ?? doc.levels,
    zones: scenario.zones ?? [],
    selections: scenario.selections,
    options:
      scenario.options ??
      doc.options.filter(
        (o) =>
          ids.has(o.nodeId) &&
          o.values.every((v) =>
            [...(v.showNodes ?? []), ...(v.hideNodes ?? [])].every((id) =>
              ids.has(id),
            ),
          ),
      ),
    resources: scenario.resources ?? doc.resources,
    lighting: scenario.lighting ?? doc.lighting,
    lights: scenario.lights ?? [],
    measurements: scenario.measurements ?? [],
    camera: scenario.camera ?? doc.camera,
    film: undefined,
    views: doc.views?.filter((v) => !v.roomId || ids.has(v.roomId)),
    snapshots: [],
  });
}
export function restoreScenario(doc: Project, scenario: Scenario): Project {
  const restored = scenarioDocument(doc, scenario);
  for (const shot of doc.film?.shots ?? []) {
    if (
      shot.targetId &&
      !restored.nodes.some((node) => node.id === shot.targetId)
    )
      throw Error(
        uiText("Un plano referencia un elemento ausente") + " · " + shot.name,
      );
    for (const event of shot.events ?? [])
      validateFilmEvent(event, shot, restored);
  }
  // A restore keeps the history and all source resources, including those used by other states.
  return checkProject({
    ...restored,
    film: doc.film,
    resources: { ...doc.resources, ...restored.resources },
    snapshots: doc.snapshots,
    modified: new Date().toISOString(),
  });
}

type Delta = ReturnType<typeof scenarioDeltaSchema.parse>;
/** What each part of a scenario writes: equal text is equal content. */
function scenarioText({ id, label, created, nodes, ...sections }: Scenario) {
  return {
    identity: { id, label, created },
    nodes: nodes.map((node) => ({ node, text: JSON.stringify(node) })),
    sections: new Map(
      Object.entries(sections).flatMap(([key, value]) =>
        value === undefined ? [] : [[key, { value, text: JSON.stringify(value) }]],
      ),
    ),
  };
}
type ScenarioText = ReturnType<typeof scenarioText>;
/** A node stays in place if it equals the one in the base and comes after the
 * last one that stayed. Undefined if the format cannot hold the difference. */
function difference(base: ScenarioText, own: ScenarioText): Delta | undefined {
  const before = new Map(base.nodes.map(({ node }, i) => [node.id, i]));
  const removed = new Set(before.keys());
  const placed: Delta["placed"] = [];
  let last = -1;
  own.nodes.forEach(({ node, text }, at) => {
    removed.delete(node.id);
    const index = before.get(node.id) ?? -1;
    if (index > last && base.nodes[index].text === text) last = index;
    else placed.push({ at, node });
  });
  const omitted = [...base.sections.keys()].filter((k) => !own.sections.has(k));
  if (!scenarioDeltaSchema.shape.omitted.safeParse(omitted).success) return;
  return {
    ...own.identity,
    base: base.identity.id,
    omitted,
    removed: [...removed],
    placed,
    ...Object.fromEntries(
      [...own.sections].flatMap(([key, { value, text }]) =>
        base.sections.get(key)?.text === text ? [] : [[key, value]],
      ),
    ),
  };
}
const byteLength = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).length;
/** The document as files hold it: this build as its writer, and each scenario
 * as its smallest difference from a complete one, if that takes less space. */
export function encodeProject(input: Project) {
  const doc = checkProject(input);
  const complete: ScenarioText[] = [];
  const snapshots = doc.snapshots.map((scenario) => {
    const own = scenarioText(scenario);
    let best: Scenario | Delta = scenario;
    let size = complete.length ? byteLength(scenario) : 0;
    for (const base of complete) {
      const delta = difference(base, own);
      const bytes = delta ? byteLength(delta) : size;
      if (delta && bytes < size) [best, size] = [delta, bytes];
    }
    if (best === scenario) complete.push(own);
    return best;
  });
  const stored = {
    ...doc,
    writerVersion: APP_VERSION,
    requires: complete.length < snapshots.length ? ["scenario-deltas"] : [],
    snapshots,
  };
  if (byteLength(stored) > LIMITS.documentBytes)
    throw Error(uiText("Documento demasiado grande"));
  return stored;
}
