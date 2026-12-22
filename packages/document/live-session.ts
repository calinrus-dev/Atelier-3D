import { z } from "zod";
import { t as uiText } from "../i18n";
import { cloneData } from "./clone";
import { materialSchema, validateProject, type Project } from "./index";

/** A visit is a private draft over the published scene, with its own history. */
export interface LiveSession {
  base: Project;
  doc: Project;
  past: Project[];
  future: Project[];
}
const LIMIT = 60;
export const startSession = (doc: Project): LiveSession => ({
  base: doc,
  doc,
  past: [],
  future: [],
});
export const commitSession = (
  session: LiveSession,
  doc: Project,
): LiveSession =>
  doc === session.doc
    ? session
    : {
        ...session,
        doc,
        past: [...session.past, session.doc].slice(-LIMIT),
        future: [],
      };
export const undoSession = (session: LiveSession): LiveSession =>
  session.past.length
    ? {
        ...session,
        doc: session.past.at(-1)!,
        past: session.past.slice(0, -1),
        future: [session.doc, ...session.future],
      }
    : session;
export const redoSession = (session: LiveSession): LiveSession =>
  session.future.length
    ? {
        ...session,
        doc: session.future[0],
        past: [...session.past, session.doc],
        future: session.future.slice(1),
      }
    : session;
/** Back to the authored scene, as one more undoable step. */
export const resetSession = (session: LiveSession): LiveSession =>
  commitSession(session, session.base);

const id = z.string().min(1).max(180);
export const liveChangesSchema = z.object({
  format: z.literal("atelier-live-changes"),
  version: z.literal(1),
  projectId: id,
  created: z.string().max(80),
  nodes: z
    .array(
      z.object({
        id,
        name: z.string().max(180),
        matrix: z.array(z.number().finite()).length(16).optional(),
        visible: z.boolean().optional(),
        materials: z
          .record(z.string().regex(/^\d+$/), materialSchema.nullable())
          .optional(),
      }),
    )
    .max(10000),
  selections: z.record(id, id),
});
export type LiveChanges = z.infer<typeof liveChangesSchema>;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Only what the visit changed: no geometry, no assets, no prices. */
export function liveChanges(base: Project, doc: Project): LiveChanges {
  const before = new Map(base.nodes.map((n) => [n.id, n]));
  return {
    format: "atelier-live-changes",
    version: 1,
    projectId: base.id,
    created: new Date().toISOString(),
    nodes: doc.nodes.flatMap((n) => {
      const old = before.get(n.id);
      if (!old || old === n) return [];
      const materials = Object.fromEntries(
        [
          ...new Set([
            ...Object.keys(old.materials),
            ...Object.keys(n.materials),
          ]),
        ]
          .filter((slot) => !same(old.materials[slot], n.materials[slot]))
          .map((slot) => [slot, cloneData(n.materials[slot] ?? null)]),
      );
      const change = {
        id: n.id,
        name: n.name,
        ...(same(old.matrix, n.matrix) ? {} : { matrix: [...n.matrix] }),
        ...(old.visible === n.visible ? {} : { visible: n.visible }),
        ...(Object.keys(materials).length ? { materials } : {}),
      };
      return Object.keys(change).length > 2 ? [change] : [];
    }),
    selections: Object.fromEntries(
      Object.entries(doc.selections).filter(
        ([key, value]) => base.selections[key] !== value,
      ),
    ),
  };
}
/** Bring a visit back into the author's project as one undoable edit. Pieces
 * that were deleted or locked since then are skipped and reported. */
export function applyLiveChanges(project: Project, input: unknown) {
  const parsed = liveChangesSchema.safeParse(input);
  if (!parsed.success)
    throw Error(uiText("El archivo no contiene cambios de una visita."));
  const changes = parsed.data;
  if (changes.projectId !== project.id)
    throw Error(uiText("Los cambios pertenecen a otro proyecto."));
  const next = cloneData(project),
    skipped: string[] = [];
  let applied = 0;
  for (const change of changes.nodes) {
    const node = next.nodes.find((n) => n.id === change.id);
    if (!node || (change.matrix && node.locked)) {
      skipped.push(change.name);
      continue;
    }
    if (change.matrix) node.matrix = change.matrix;
    if (change.visible !== undefined) node.visible = change.visible;
    for (const [slot, edit] of Object.entries(change.materials ?? {})) {
      if (!edit) {
        delete node.materials[slot];
        continue;
      }
      // Publishing bakes the author's texture into the model, so a visit that
      // only tints it says so with a bare colour: keep what lies underneath.
      const merged = edit.surface ? edit : { ...node.materials[slot], ...edit };
      // The supplier line priced the finish that has just been replaced.
      if (!edit.supply) delete merged.supply;
      node.materials[slot] = merged;
    }
    applied++;
  }
  for (const [optionId, valueId] of Object.entries(changes.selections)) {
    const option = next.options.find((o) => o.id === optionId);
    if (!option?.values.some((v) => v.id === valueId)) continue;
    next.selections[optionId] = valueId;
    applied++;
  }
  return { document: validateProject(next), applied, skipped };
}
