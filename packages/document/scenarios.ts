import { t as uiText } from "../i18n";
import { cloneData } from "./clone";
import { defaultBudget } from "./commercial";
import { validateFilmEvent } from "./film";
import { validateProject, type Project } from "./index";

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
  return validateProject({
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
  return validateProject({
    ...restored,
    film: doc.film,
    resources: { ...doc.resources, ...restored.resources },
    snapshots: doc.snapshots,
    modified: new Date().toISOString(),
  });
}
