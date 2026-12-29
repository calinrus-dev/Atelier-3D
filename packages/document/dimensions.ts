import { Matrix4, Vector3 } from "three";
import { z } from "zod";
import { withUnknownFields } from "./format";
import type { Project, SceneNode } from "./index";
import { projectLevels } from "./levels";
import {
  measuredDistance,
  measurementLabel,
  measurementPointSchema,
  measurementSchema,
  type Measurement,
  type MeasurementPoint,
} from "./precision";
import { t } from "../i18n";

const endpoint = z
  .object({
    point: measurementPointSchema,
    nodeId: z.string().min(1).max(120).optional(),
  })
  .strict();
export type MeasurementEndpoint = z.infer<typeof endpoint>;
const fields = measurementSchema
  .pick({
    name: true,
    projection: true,
    unit: true,
    offset: true,
    visible: true,
    tone: true,
  })
  .partial()
  .extend({
    levelId: measurementSchema.shape.levelId.nullable(),
    a: endpoint.optional(),
    b: endpoint.optional(),
  });
export const measurementEditSchema = z.discriminatedUnion("action", [
  fields
    .extend({ action: z.literal("insert"), a: endpoint, b: endpoint })
    .strict(),
  fields
    .extend({ action: z.literal("update"), id: measurementSchema.shape.id })
    .strict(),
  z
    .object({ action: z.literal("remove"), id: measurementSchema.shape.id })
    .strict(),
]);
/** An edit parses the stored measurement, so this keeps its unknown fields. */
const storedMeasurement = withUnknownFields(measurementSchema, "keep");
export type MeasurementEdit = z.infer<typeof measurementEditSchema>;
export type ResolvedMeasurement = Measurement & {
  length: number;
  label: string;
  elevation: number;
  status: "ok" | "missing" | "mixed-levels";
};

/** Reuse world matrices for an entire set of drawing objects and witnesses. */
export function dimensionCoordinates(nodes: SceneNode[]) {
  const index = new Map(nodes.map((n) => [n.id, n]));
  const matrices = new Map<string, Matrix4>();
  const world = (id: string): Matrix4 => {
    const cached = matrices.get(id);
    if (cached) return cached;
    const node = index.get(id);
    if (!node) throw Error(t("No se encuentra el objeto de referencia."));
    const matrix = new Matrix4().fromArray(node.matrix);
    if (node.parentId) matrix.premultiply(world(node.parentId));
    matrices.set(id, matrix);
    return matrix;
  };
  const position = (p: MeasurementEndpoint): MeasurementPoint =>
    p.nodeId
      ? new Vector3(...p.point).applyMatrix4(world(p.nodeId)).toArray()
      : p.point;
  return { index, world, position };
}
function resolver(doc: Project) {
  const coords = dimensionCoordinates(doc.nodes),
    levels = projectLevels(doc);
  const below = (y: number) =>
    levels.filter((l) => l.elevation <= y + 0.001).at(-1) ?? levels[0];
  const levelOf = (ref: Measurement["anchorA"]) => {
    let node = ref && coords.index.get(ref.nodeId);
    while (node) {
      if (node.levelId) {
        const level = levels.find((l) => l.id === node!.levelId);
        if (level) return level;
      }
      if (node.roomConfig) {
        const elevation = coords.world(node.id).elements[13];
        return (
          levels.find((l) => Math.abs(l.elevation - elevation) < 0.001) ?? {
            id: `level-${elevation}`,
            elevation,
          }
        );
      }
      node = node.parentId ? coords.index.get(node.parentId) : undefined;
    }
    return undefined;
  };
  return (m: Measurement): ResolvedMeasurement => {
    const bound = (ref: Measurement["anchorA"], fallback: MeasurementPoint) =>
      ref && coords.index.has(ref.nodeId) ? coords.position(ref) : fallback;
    const a = bound(m.anchorA, m.a),
      b = bound(m.anchorB, m.b);
    const levelA = levelOf(m.anchorA),
      levelB = levelOf(m.anchorB);
    const assigned = m.levelId
      ? levels.find((l) => l.id === m.levelId)
      : undefined;
    const level = assigned ?? levelA ?? levelB ?? below(Math.min(a[1], b[1]));
    const missing =
      (m.anchorA && !coords.index.has(m.anchorA.nodeId)) ||
      (m.anchorB && !coords.index.has(m.anchorB.nodeId)) ||
      (m.levelId && !assigned);
    const status = missing
      ? "missing"
      : m.projection === "plan" &&
          !assigned &&
          levelA &&
          levelB &&
          Math.abs(levelA.elevation - levelB.elevation) > 0.001
        ? "mixed-levels"
        : "ok";
    const solved = { ...m, a, b };
    return {
      ...solved,
      levelId: level.id,
      elevation: level.elevation,
      status,
      length: measuredDistance(solved),
      label: measurementLabel(solved),
    };
  };
}
export function resolveMeasurements(doc: Project): ResolvedMeasurement[] {
  return doc.measurements?.length ? doc.measurements.map(resolver(doc)) : [];
}
/** World coordinates are retained as a fallback if a referenced node is removed. */
export function refreshMeasurementPoints(doc: Project) {
  if (!doc.measurements?.some((m) => m.anchorA || m.anchorB)) return;
  const coords = dimensionCoordinates(doc.nodes);
  for (const m of doc.measurements)
    for (const key of ["a", "b"] as const) {
      const ref = key === "a" ? m.anchorA : m.anchorB;
      if (!ref || !coords.index.has(ref.nodeId)) continue;
      const world = coords.position(ref);
      if (world.some((n, i) => n !== m[key][i])) m[key] = world;
    }
}
/** Omit private references and unresolved annotations from client artifacts. */
export function publishedMeasurements(doc: Project, ids: ReadonlySet<string>) {
  if (!doc.measurements) return undefined;
  const resolve = resolver(doc);
  return doc.measurements.flatMap((m) => {
    if (
      !m.visible ||
      [m.anchorA, m.anchorB].some((a) => a && !ids.has(a.nodeId))
    )
      return [];
    const solved = resolve(m);
    return solved.status === "ok" ? [{ ...m, a: solved.a, b: solved.b }] : [];
  });
}
/** Coordinates of the dimension line and its extension lines, in metres. */
export function dimensionLine(m: Measurement, elevation = m.a[1]) {
  const a = new Vector3(...m.a),
    b = new Vector3(...m.b);
  if (m.projection === "plan") {
    a.y = elevation;
    b.y = elevation;
  }
  const d = new Vector3(b.x - a.x, 0, b.z - a.z);
  const shift = new Vector3(-d.z, 0, d.x)
    .normalize()
    .multiplyScalar(m.projection === "plan" ? (m.offset ?? 0) : 0);
  return { a, b, start: a.clone().add(shift), end: b.clone().add(shift) };
}
export function applyMeasurementEdit(
  doc: Project,
  input: MeasurementEdit,
): string {
  const edit = measurementEditSchema.parse(input);
  const current = doc.measurements ?? [];
  const prior =
    edit.action === "insert"
      ? undefined
      : current.find((m) => m.id === edit.id);
  if (edit.action !== "insert" && !prior)
    throw Error(t("No se encuentra la cota."));
  if (edit.action === "remove") {
    doc.measurements = current.filter((m) => m.id !== edit.id);
    return edit.id;
  }
  if (!prior && current.length >= 100)
    throw Error(t("El proyecto admite hasta 100 cotas."));
  const { a, b, action: _, levelId, ...changes } = edit;
  const coords = dimensionCoordinates(doc.nodes);
  const fields = (
    p: MeasurementEndpoint | undefined,
    oldRef: Measurement["anchorA"],
    oldWorld: MeasurementPoint | undefined,
  ) => {
    if (!p) return { anchor: oldRef, point: oldWorld! };
    return {
      anchor: p.nodeId
        ? { ...oldRef, nodeId: p.nodeId, point: p.point }
        : undefined,
      point: coords.position(p),
    };
  };
  const start = fields(a, prior?.anchorA, prior?.a),
    end = fields(b, prior?.anchorB, prior?.b);
  const next = storedMeasurement.parse({
    name: t("Medida {0}", [current.length + 1]),
    visible: true,
    ...prior,
    ...changes,
    id: prior?.id ?? crypto.randomUUID(),
    a: start.point,
    b: end.point,
    anchorA: start.anchor,
    anchorB: end.anchor,
    levelId: levelId === undefined ? prior?.levelId : (levelId ?? undefined),
  });
  const resolved = resolver(doc)(next);
  const changesGeometry =
    !prior ||
    a ||
    b ||
    edit.projection !== undefined ||
    edit.levelId !== undefined;
  if (changesGeometry && resolved.status === "missing")
    throw Error(t("No se encuentra el objeto o la planta de referencia."));
  if (changesGeometry && resolved.status === "mixed-levels")
    throw Error(
      t(
        "Los extremos están en plantas distintas. Elige la planta de proyección.",
      ),
    );
  if (changesGeometry && resolved.length < 0.0001)
    throw Error(t("Los extremos de la cota deben estar separados."));
  doc.measurements = prior
    ? current.map((m) => (m.id === prior.id ? next : m))
    : [...current, next];
  return next.id;
}
