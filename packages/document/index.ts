import { z } from "zod";
import { sectionSchema, measurementSchema } from "./precision";
import { behaviorSchema } from "./behavior";
import { mirrorSchema } from "./mirror";
import { commercialSchema, budgetSchema, sourceInfoSchema } from "./commercial";
import { filmSchema } from "./film";
import { cameraSchema } from "./camera";
import { openingSchema, cellSchema, validateRoomShape } from "./spatial";
import { lightSchema, environmentSchema } from "./environment";

const id = z
  .string()
  .min(1)
  .max(180)
  .regex(/^[a-zA-Z0-9_:/.-]+$/);
export const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);
const matrix = z
  .array(z.number().finite())
  .length(16)
  .refine(
    (v) =>
      Math.abs(
        v[0] * (v[5] * v[10] - v[6] * v[9]) -
          v[4] * (v[1] * v[10] - v[2] * v[9]) +
          v[8] * (v[1] * v[6] - v[2] * v[5]),
      ) > 1e-12,
    "Transformación singular",
  );
export const surfaceSchema = z.enum([
  "original",
  "oak",
  "parquet",
  "terrazzo",
  "tiles",
  "marble",
  "concrete",
  "carpet",
  "brick",
  "paint",
  "linen",
  "plaster",
  "stone",
]);
export const roomConfigSchema = z.object({
  width: z.number().min(1).max(60),
  depth: z.number().min(1).max(60),
  height: z.number().min(1.8).max(8),
  thickness: z.number().min(0.05).max(0.6),
  ceiling: z.boolean(),
  walls: z.tuple([z.boolean(), z.boolean(), z.boolean(), z.boolean()]),
  cells: z.array(cellSchema).min(1).max(64).optional(),
  openings: z.array(openingSchema).max(100).optional(),
});
export type RoomConfig = z.infer<typeof roomConfigSchema>;
export const defaultRoom: RoomConfig = {
  width: 5,
  depth: 4,
  height: 2.7,
  thickness: 0.15,
  ceiling: true,
  walls: [true, true, true, true],
};
export const creditSchema = z.object({
  name: z.string().max(180),
  author: z.string().max(240),
  license: z.enum(["CC0-1.0", "CC-BY-4.0"]),
  url: z.url().max(1000),
  notes: z.string().max(500).optional(),
});
export type AssetCredit = z.infer<typeof creditSchema>;
export const materialSchema = z.object({
  surface: surfaceSchema.optional(),
  tileSize: z.number().min(0.05).max(10).optional(),
  rotation: z.number().min(0).max(360).optional(),
  color: z
    .string()
    .regex(/^#[a-fA-F0-9]{6}$/)
    .optional(),
  roughness: z.number().min(0).max(1).optional(),
  metalness: z.number().min(0).max(1).optional(),
});
export const nodeSchema = z.object({
  mirror: mirrorSchema.optional(),
  behavior: behaviorSchema.optional(),
  commercial: commercialSchema.optional(),
  sourceInfo: sourceInfoSchema.optional(),
  id,
  parentId: id.nullable(),
  name: z.string().min(1).max(180),
  asset: hashSchema,
  path: z.string().regex(/^(\d+(\/\d+)*)?$/),
  sourceNode: z.number().int().nonnegative().optional(),
  matrix,
  visible: z.boolean(),
  published: z.boolean(),
  locked: z.boolean(),
  materials: z.record(z.string().regex(/^\d+$/), materialSchema),
  roomConfig: roomConfigSchema.optional(),
  geometryBaked: z.boolean().optional(),
  surfaceRole: z
    .enum(["floor", "north", "south", "east", "west", "ceiling", "wall"])
    .optional(),
  wallConfig: z
    .object({
      length: z.number().min(0.1).max(30),
      height: z.number().min(0.1).max(8),
      thickness: z.number().min(0.05).max(0.6),
    })
    .optional(),
  catalogId: z.string().max(120).optional(),
  support: z.enum(["floor", "surface", "wall", "ceiling"]).optional(),
  measured: z.boolean().optional(),
});
const valueSchema = z.object({
  id,
  label: z.string().min(1).max(80),
  color: z
    .string()
    .regex(/^#[a-fA-F0-9]{6}$/)
    .optional(),
  visible: z.boolean().optional(),
  showNodes: z.array(id).max(100).optional(),
  hideNodes: z.array(id).max(100).optional(),
  roughness: z.number().min(0).max(1).optional(),
  metalness: z.number().min(0).max(1).optional(),
});
export const optionSchema = z.object({
  id,
  label: z.string().min(1).max(80),
  nodeId: id,
  slot: z.number().int().min(0).max(128),
  kind: z.enum(["color", "material", "visibility", "model"]),
  values: z.array(valueSchema).min(2).max(30),
  initial: id,
  published: z.boolean(),
});
export const lightingSchema = z.object({
  section: sectionSchema.optional(),
  background: z.union([
    z.literal("auto"),
    z.string().regex(/^#[a-fA-F0-9]{6}$/),
  ]),
  exposure: z.number().min(0.5).max(1.6),
  cutaway: z.boolean().optional(),
  environment: environmentSchema.optional(),
});
const snapshotSchema = z.object({
  id,
  label: z.string().max(80),
  created: z.string(),
  lighting: lightingSchema.optional(),
  lights: z.array(lightSchema).max(32).optional(),
  nodes: z.array(nodeSchema).max(10000),
  selections: z.record(id, id),
});
export const defaultLighting = { background: "auto", exposure: 0.9 };
export const catalogCollectionSchema = z.object({
  id,
  name: z.string().min(1).max(100),
  items: z.array(z.string().max(200)).max(5000),
});
export type CatalogCollection = z.infer<typeof catalogCollectionSchema>;
export const projectSchema = z.object({
  resourcePack: z
    .object({
      version: z.literal(1),
      entries: z
        .array(
          z.object({
            name: z.string().min(1).max(180),
            nodeIds: z.array(id).min(1).max(10000),
            category: z.string().max(100),
            tags: z.array(z.string().max(100)).max(100),
            thumbnail: z
              .string()
              .max(1500000)
              .refine(
                (s) =>
                  !s ||
                  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(
                    s,
                  ),
              ),
            revision: z.string().max(180),
          }),
        )
        .min(1)
        .max(100),
    })
    .optional(),
  budget: budgetSchema.optional(),
  measurements: z.array(measurementSchema).max(100).optional(),
  format: z.literal("atelier-project"),
  version: z.literal(1),
  id,
  name: z.string().min(1).max(180),
  nodes: z.array(nodeSchema).max(10000),
  resources: z.record(
    hashSchema,
    z.object({
      name: z.string().max(180),
      bytes: z.number().int().nonnegative(),
      credits: z.array(creditSchema).max(100).optional(),
    }),
  ),
  options: z.array(optionSchema).max(1000),
  selections: z.record(id, id),
  snapshots: z.array(snapshotSchema).max(12),
  camera: cameraSchema,
  modified: z.string(),
  lighting: lightingSchema.optional(),
  lights: z.array(lightSchema).max(32).optional(),
  film: filmSchema.optional(),
  catalogs: z.array(catalogCollectionSchema).max(200).optional(),
  room: z
    .object({
      width: z.number().min(1).max(60),
      depth: z.number().min(1).max(60),
      height: z.number().min(1).max(10),
      thickness: z.number().min(0.05).max(1),
    })
    .optional(),
});
export type Project = z.infer<typeof projectSchema>;
export type SceneNode = z.infer<typeof nodeSchema>;
export type Option = z.infer<typeof optionSchema>;
export type MaterialEdit = z.infer<typeof materialSchema>;
export type CameraState = Project["camera"];
export const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function newProject(name = "Mi proyecto"): Project {
  return {
    format: "atelier-project",
    version: 1,
    id: crypto.randomUUID(),
    name,
    nodes: [],
    resources: {},
    options: [],
    selections: {},
    snapshots: [],
    camera: { position: [8, 6, 9], target: [0, 0.8, 0], fov: 38 },
    modified: new Date().toISOString(),
  };
}
export function validateProject(input: unknown): Project {
  const doc = projectSchema.parse(input);
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  if (nodes.size !== doc.nodes.length)
    throw Error("Identificadores de nodo duplicados");
  const shotIds = new Set<string>();
  for (const shot of doc.film?.shots ?? []) {
    if (shotIds.has(shot.id))
      throw Error("Identificadores de plano duplicados");
    shotIds.add(shot.id);
    if (shot.targetId && !nodes.has(shot.targetId))
      throw Error("Un plano referencia un elemento ausente");
    if (shot.preset === "path" && !shot.path)
      throw Error("Faltan los puntos del recorrido");
    if (shot.preset === "saved" && !shot.camera)
      throw Error("Falta la cámara del plano guardado");
  }
  const lightIds = new Set<string>();
  for (const light of doc.lights ?? []) {
    if (lightIds.has(light.id) || (light.roomId && !nodes.has(light.roomId)))
      throw Error("Luminaria duplicada o estancia ausente");
    lightIds.add(light.id);
  }
  for (const n of doc.nodes) {
    if (n.roomConfig) validateRoomShape(n.roomConfig);
    if (!doc.resources[n.asset]) throw Error("Falta un recurso del proyecto");
    let cursor: SceneNode | undefined = n;
    const visited = new Set<string>();
    while (cursor) {
      if (visited.has(cursor.id) || visited.size > 100)
        throw Error("Jerarquía cíclica o demasiado profunda");
      visited.add(cursor.id);
      if (cursor.parentId && !nodes.has(cursor.parentId))
        throw Error("Padre inexistente");
      cursor = cursor.parentId ? nodes.get(cursor.parentId) : undefined;
    }
  }
  const options = new Set<string>();
  for (const o of doc.options) {
    if (
      options.has(o.id) ||
      !nodes.has(o.nodeId) ||
      !o.values.some((v) => v.id === o.initial) ||
      new Set(o.values.map((v) => v.id)).size !== o.values.length
    )
      throw Error("Opción inválida");
    options.add(o.id);
    for (const value of o.values)
      for (const target of [
        ...(value.showNodes ?? []),
        ...(value.hideNodes ?? []),
      ])
        if (!nodes.has(target))
          throw Error("Una variante referencia un nodo ausente");
    if (
      doc.selections[o.id] &&
      !o.values.some((v) => v.id === doc.selections[o.id])
    )
      throw Error("Selección inválida");
  }
  return doc;
}
export function descendants(nodes: SceneNode[], root: string): Set<string> {
  const ids = new Set([root]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of nodes)
      if (n.parentId && ids.has(n.parentId) && !ids.has(n.id)) {
        ids.add(n.id);
        changed = true;
      }
  }
  return ids;
}
export function publishedNodes(doc: Project): SceneNode[] {
  const excluded = new Set<string>();
  for (const n of doc.nodes)
    if (!n.published)
      for (const i of descendants(doc.nodes, n.id)) excluded.add(i);
  return doc.nodes.filter((n) => !excluded.has(n.id));
}
export function parseMeasure(text: string): number {
  const match = text.trim().match(/^(-?\d+(?:[.,]\d+)?)\s*(m|cm|mm)?$/i);
  if (!match) throw Error("Escribe una medida, por ejemplo 2,20 m");
  const n =
    Number(match[1].replace(",", ".")) /
    (match[2]?.toLowerCase() === "cm"
      ? 100
      : match[2]?.toLowerCase() === "mm"
        ? 1000
        : 1);
  if (!Number.isFinite(n)) throw Error("Medida inválida");
  return n;
}
export function frameCount(duration: number, fps: number) {
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 180 ||
    ![24, 25, 30, 60].includes(fps)
  )
    throw Error("Duración o FPS fuera de rango");
  return Math.max(1, Math.round(duration * fps));
}
export const libraryScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("all-projects") }),
  z.object({
    kind: z.literal("selected-projects"),
    projectIds: z.array(id).min(1),
  }),
  z.object({ kind: z.literal("single-project"), projectId: id }),
]);
export type LibraryScope = z.infer<typeof libraryScopeSchema>;
export interface LibraryAsset {
  id: string;
  revision: string;
  name: string;
  scope: LibraryScope;
  nodes: SceneNode[];
  resources: Project["resources"];
  thumbnail: string;
  category: string;
  tags: string[];
  favorite: boolean;
}
export function libraryVisible(scope: LibraryScope, projectId: string) {
  return (
    scope.kind === "all-projects" ||
    (scope.kind === "single-project"
      ? scope.projectId === projectId
      : scope.projectIds.includes(projectId))
  );
}
