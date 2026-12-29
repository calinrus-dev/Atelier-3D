import { refreshMeasurementPoints } from "./dimensions";
import { notebookSchema } from "./notebook";
import { t as uiText } from "../i18n";
import { audioSchema } from "./audio";
import { clientChoiceSchema, clientOfferSchema } from "./client-choice";
import { architectureSchema, syncArchitecture } from "./architecture-model";
import { bakeSchema } from "./bake";
import { z } from "zod";
import { sectionSchema, measurementSchema } from "./precision";
import { behaviorSchema } from "./behavior";
import { mirrorSchema } from "./mirror";
import {
  commercialSchema,
  budgetSchema,
  sourceInfoSchema,
  finishSupplySchema,
} from "./commercial";
import { filmSchema } from "./film";
import { cameraSchema } from "./camera";
import {
  openingSchema,
  cellSchema,
  wallRefSchema,
  validateRoomShape,
} from "./spatial";
import { lightSchema, environmentSchema } from "./environment";
import { solarStudySchema } from "./solar-study";
import { APP_VERSION } from "./version";
import {
  DocumentFormatError,
  LIMITS,
  fileIdSchema as fileId,
  hashSchema,
  localIdSchema as id,
  lostFields,
  matrixSchema as matrix,
  placeNodes,
  readableVersion,
  requiresSchema,
  withUnknownFields,
  withoutReservedKeys,
  writerVersionSchema,
} from "./format";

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
  "leather",
  "velvet",
  "smooth",
]);
const roomFields = z.object({
  width: z.number().min(1).max(60),
  depth: z.number().min(1).max(60),
  height: z.number().min(1.8).max(8),
  thickness: z.number().min(0.05).max(0.6),
  ceiling: z.boolean(),
  walls: z.tuple([z.boolean(), z.boolean(), z.boolean(), z.boolean()]),
  cells: z.array(cellSchema).min(1).max(64).optional(),
  openings: z.array(openingSchema).max(100).optional(),
  wallRefs: z.array(wallRefSchema).max(256).optional(),
  slabOpenings: z
    .array(
      z.object({
        id,
        x: z.number().finite(),
        z: z.number().finite(),
        width: z.number().min(0.2).max(30),
        depth: z.number().min(0.2).max(30),
        surface: z.enum(["floor", "ceiling", "both"]),
      }),
    )
    .max(32)
    .optional(),
});
/** Editing a room parses the stored one, so this schema keeps unknown fields. */
export const roomConfigSchema = withUnknownFields(roomFields, "keep");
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
  supply: finishSupplySchema.optional(),
  maps: z
    .object({
      color: hashSchema.optional(),
      normal: hashSchema.optional(),
      roughness: hashSchema.optional(),
      metalness: hashSchema.optional(),
      ao: hashSchema.optional(),
      emissive: hashSchema.optional(),
    })
    .optional(),
  transmission: z.number().min(0).max(1).optional(),
  ior: z.number().min(1).max(2.33).optional(),
  thickness: z.number().min(0).max(10).optional(),
  clearcoat: z.number().min(0).max(1).optional(),
  clearcoatRoughness: z.number().min(0).max(1).optional(),
  anisotropy: z.number().min(0).max(1).optional(),
  anisotropyRotationDegrees: z.number().min(0).max(360).optional(),
  sheenColor: z
    .string()
    .regex(/^#[a-fA-F0-9]{6}$/)
    .optional(),
  sheenRoughness: z.number().min(0).max(1).optional(),
  attenuationColor: z
    .string()
    .regex(/^#[a-fA-F0-9]{6}$/)
    .optional(),
  attenuationDistance: z.number().min(0.001).max(100).optional(),
  liquid: z
    .object({
      enabled: z.boolean(),
      speed: z.number().min(0).max(5).optional(),
      scale: z.number().min(0.2).max(20).optional(),
    })
    .optional(),
  emissive: z
    .string()
    .regex(/^#[a-fA-F0-9]{6}$/)
    .optional(),
  emissiveIntensity: z.number().min(0).max(100).optional(),
  normalStrength: z.number().min(0).max(3).optional(),
  surface: surfaceSchema.optional(),
  tileSize: z.number().min(0.05).max(10).optional(),
  groutMillimetres: z.number().min(0).max(20).optional(),
  rotation: z.number().min(0).max(360).optional(),
  color: z
    .string()
    .regex(/^#[a-fA-F0-9]{6}$/)
    .optional(),
  roughness: z.number().min(0).max(1).optional(),
  metalness: z.number().min(0).max(1).optional(),
});
const nodeFields = z.object({
  audio: audioSchema.optional(),
  collisionMode: z.enum(["solid", "surface", "none"]).optional(),
  walkable: z.boolean().optional(),
  sourceKey: z.string().max(360).optional(),
  sourceKind: z.string().max(80).optional(),
  sourceBinding: z
    .object({
      definitionId: id,
      revision: hashSchema,
      name: z.string().min(1).max(180),
      rootPath: z.string().regex(/^(\d+(\/\d+)*)?$/),
      units: z.enum(["m", "cm", "mm", "in", "ft"]),
      up: z.enum(["Y", "Z"]),
    })
    .optional(),
  levelId: id.optional(),
  stairs: z
    .object({
      width: z.number().min(0.6).max(6),
      height: z.number().min(0.2).max(8),
      depth: z.number().min(0.6).max(20),
      steps: z.number().int().min(2).max(50),
    })
    .optional(),
  doorOpening: z.string().max(180).optional(),
  mirror: mirrorSchema.optional(),
  behavior: behaviorSchema.optional(),
  commercial: commercialSchema.optional(),
  sourceInfo: sourceInfoSchema.optional(),
  id: fileId,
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
  roomConfig: roomFields.optional(),
  geometryBaked: z.boolean().optional(),
  surfaceRole: z
    .enum([
      "floor",
      "north",
      "south",
      "east",
      "west",
      "ceiling",
      "wall",
      "door",
      "stairs",
    ])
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
  referenceImage: z.boolean().optional(),
  referenceSettings: z
    .object({
      widthPixels: z.number().positive(),
      heightPixels: z.number().positive(),
      metresPerPixel: z.number().positive().max(100),
      referenceMetres: z.number().positive().max(200),
      opacity: z.number().min(0.05).max(1),
    })
    .optional(),
});
export const nodeSchema = withUnknownFields(nodeFields, "keep");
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
  id: fileId,
  label: z.string().min(1).max(80),
  nodeId: id,
  slot: z.number().int().min(0).max(128),
  kind: z.enum(["color", "material", "visibility", "model"]),
  values: z.array(valueSchema).min(LIMITS.minVariants).max(LIMITS.maxVariants),
  initial: id,
  published: z.boolean(),
});
export const lightingSchema = z.object({
  solarStudy: solarStudySchema.optional(),
  section: sectionSchema.optional(),
  background: z.union([
    z.literal("auto"),
    z.string().regex(/^#[a-fA-F0-9]{6}$/),
  ]),
  exposure: z.number().min(0.5).max(1.6),
  cutaway: z.boolean().optional(),
  environment: environmentSchema.optional(),
});
const levelSchema = z.object({
  id,
  name: z.string().min(1).max(100),
  elevation: z.number().min(-100).max(300),
});
const zoneSchema = z.object({
  id,
  name: z.string().min(1).max(100),
  roomIds: z.array(id).min(1).max(100),
});
const absent = z.never().optional();
const snapshotSchema = z.object({
  // Reserved for differences, which are the only entries that have a base.
  base: absent,
  omitted: absent,
  removed: absent,
  placed: absent,
  budget: budgetSchema.optional(),
  bake: bakeSchema.optional(),
  zones: z.array(zoneSchema).max(LIMITS.zones).optional(),
  levels: z.array(levelSchema).max(LIMITS.levels).optional(),
  id: fileId,
  label: z.string().max(80),
  created: z.string(),
  lighting: lightingSchema.optional(),
  lights: z.array(lightSchema).max(32).optional(),
  nodes: z.array(nodeSchema).max(LIMITS.nodes),
  selections: z.record(id, id),
  options: z.array(optionSchema).max(LIMITS.options).optional(),
  resources: z
    .record(
      hashSchema,
      z.object({
        name: z.string().max(180),
        bytes: z.number().int().nonnegative().max(LIMITS.assetBytes),
        credits: z.array(creditSchema).max(100).optional(),
      }),
    )
    .optional(),
  camera: cameraSchema.optional(),
  measurements: z.array(measurementSchema).max(100).optional(),
});
/** A scenario stored as what differs from `base`, a complete one earlier in the
 * list. A section that is absent equals the base, unless `omitted` names it. */
export const scenarioDeltaSchema = snapshotSchema
  .partial({ selections: true })
  .extend({
    nodes: absent,
    base: fileId,
    omitted: z.array(z.string().max(80)).max(32),
    removed: z.array(fileId).max(LIMITS.nodes),
    placed: z
      .array(z.object({ at: z.number().int().min(0), node: nodeSchema }))
      .max(LIMITS.nodes),
  });
export const defaultLighting = { background: "auto", exposure: 0.9 };
export const catalogCollectionSchema = z.object({
  id,
  name: z.string().min(1).max(100),
  items: z.array(z.string().max(200)).max(5000),
});
export type CatalogCollection = z.infer<typeof catalogCollectionSchema>;
export const photoSamplingSchema = z.enum(["off", "radiance-cache"]);
const projectFields = z.object({
  photoSampling: photoSamplingSchema.optional(),
  notebook: notebookSchema.optional(),
  issuedProposals: z.array(clientOfferSchema).max(2000).optional(),
  clientDecision: clientChoiceSchema.optional(),
  architecture: architectureSchema.optional(),
  bake: bakeSchema.optional(),
  zones: z.array(zoneSchema).max(LIMITS.zones).optional(),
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
  version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  writerVersion: writerVersionSchema.optional(),
  requires: requiresSchema.optional(),
  levels: z.array(levelSchema).max(LIMITS.levels).optional(),
  views: z
    .array(
      z.object({
        id,
        name: z.string().min(1).max(100),
        camera: cameraSchema,
        mode: z.enum(["scene", "plan", "walk"]),
        published: z.boolean(),
        roomId: id.optional(),
        chapter: z.string().max(100).optional(),
        description: z.string().max(1000).optional(),
        hotspot: z.boolean().optional(),
      }),
    )
    .max(100)
    .optional(),
  id: fileId,
  name: z.string().min(1).max(180),
  nodes: z.array(nodeSchema).max(LIMITS.nodes),
  resources: z.record(
    hashSchema,
    z.object({
      name: z.string().max(180),
      bytes: z.number().int().nonnegative().max(LIMITS.assetBytes),
      credits: z.array(creditSchema).max(100).optional(),
    }),
  ),
  options: z.array(optionSchema).max(LIMITS.options),
  selections: z.record(id, id),
  snapshots: z.array(snapshotSchema).max(LIMITS.scenarios),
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
export const projectSchema = withUnknownFields(projectFields, "keep");
export type Project = z.infer<typeof projectSchema>;
/** Version 3 on disk. In memory every scenario is complete. */
const storedProjectSchema = withUnknownFields(
  projectFields.extend({
    snapshots: z
      .array(z.union([snapshotSchema, scenarioDeltaSchema]))
      .max(LIMITS.scenarios),
  }),
  "keep",
);
const knownProjectSchema = withUnknownFields(projectFields, "drop");
/** A field that this build does not know can be private: never publish it. */
export const knownFields = (doc: Project): Project =>
  knownProjectSchema.parse(doc);

export function setPhotoSampling(doc: Project, method: z.infer<typeof photoSamplingSchema>) {
  doc.photoSampling = photoSamplingSchema.parse(method);
}
export type SceneNode = z.infer<typeof nodeSchema>;
export type Option = z.infer<typeof optionSchema>;
export type MaterialEdit = z.infer<typeof materialSchema>;
export type CameraState = Project["camera"];
export const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function newProject(name = "Mi proyecto"): Project {
  return {
    format: "atelier-project",
    version: 3,
    writerVersion: APP_VERSION,
    requires: [],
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
/** Apply each difference to its base, which must be complete and come first. */
function completeScenarios(stored: z.infer<typeof storedProjectSchema>) {
  const complete = new Map<string, Project["snapshots"][number]>();
  return stored.snapshots.map((entry) => {
    if (entry.base === undefined) {
      complete.set(entry.id, entry);
      return entry;
    }
    const { base: baseId, omitted, removed, placed, ...own } = entry;
    const base = complete.get(baseId);
    const nodes = base && placeNodes(base.nodes, removed, placed);
    const inherited = new Set(Object.keys(base ?? {}));
    for (const key of ["nodes", "selections", ...Object.keys(own)])
      inherited.delete(key);
    if (
      !nodes ||
      !stored.requires?.includes("scenario-deltas") ||
      !omitted.every((key) => inherited.delete(key))
    )
      throw new DocumentFormatError("invalid", [`snapshots.${entry.id}`]);
    const scenario = { ...base, ...own, nodes };
    for (const key of omitted) Reflect.deleteProperty(scenario, key);
    return scenario;
  });
}
/** Open a document from outside: migrate it to version 3, complete its
 * scenarios and refuse it if saving would lose any of its fields. */
export function validateProject(input: unknown): Project {
  if (readableVersion(input) < 3)
    return withoutReservedKeys(checkProject(input));
  const stored = storedProjectSchema.parse(input);
  const doc = checkProject({ ...stored, snapshots: completeScenarios(stored) });
  const lost = lostFields(input as object, stored);
  if (lost.length) throw new DocumentFormatError("unknown-fields", lost);
  return doc;
}
/** Check a document already in memory, such as the result of an edit. */
export function checkProject(input: unknown): Project {
  const doc = projectSchema.parse(input);
  if (doc.film?.audio && !doc.resources[doc.film.audio.asset])
    throw Error(uiText("Falta la pista de audio del vídeo"));
  doc.version = 3;
  doc.writerVersion ??= APP_VERSION;
  doc.requires = [];
  if (
    doc.lighting?.environment?.hdrAsset &&
    !doc.resources[doc.lighting.environment.hdrAsset]
  )
    throw Error(uiText("Falta el entorno HDR del proyecto"));
  const snapshotIds = new Set<string>();
  if (doc.bake && !doc.resources[doc.bake.asset])
    throw Error(uiText("Falta el recurso de iluminación calculada"));
  for (const snapshot of doc.snapshots) {
    if (snapshotIds.has(snapshot.id))
      throw Error(uiText("Identificadores de escenario duplicados"));
    snapshotIds.add(snapshot.id);
    if (Object.keys(snapshot.resources ?? {}).some((h) => !doc.resources[h]))
      throw Error(uiText("Faltan recursos de escenario en el proyecto"));
    const ids = new Set(snapshot.nodes.map((n) => n.id));
    checkProject({
      ...doc,
      nodes: snapshot.nodes,
      selections: snapshot.selections,
      bake: snapshot.bake,
      levels: snapshot.levels ?? doc.levels,
      lighting: snapshot.lighting ?? doc.lighting,
      snapshots: [],
      resources: snapshot.resources ?? doc.resources,
      options:
        snapshot.options ??
        doc.options.filter(
          (o) =>
            ids.has(o.nodeId) &&
            o.values.every((v) =>
              [...(v.showNodes ?? []), ...(v.hideNodes ?? [])].every((id) =>
                ids.has(id),
              ),
            ),
        ),
      film: undefined,
      views: [],
      zones: snapshot.zones ?? [],
      lights: snapshot.lights ?? [],
      measurements: snapshot.measurements ?? [],
      camera: snapshot.camera ?? doc.camera,
    });
  }
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  if (nodes.size !== doc.nodes.length)
    throw Error(uiText("Identificadores de nodo duplicados"));
  const levelIds = new Set<string>();
  const zoneIds = new Set<string>();
  for (const zone of doc.zones ?? []) {
    if (
      zoneIds.has(zone.id) ||
      zone.roomIds.some((id) => !nodes.has(id)) ||
      new Set(zone.roomIds).size !== zone.roomIds.length
    )
      throw Error(uiText("Zona duplicada o estancia ausente"));
    zoneIds.add(zone.id);
  }
  for (const level of doc.levels ?? []) {
    if (levelIds.has(level.id))
      throw Error(uiText("Identificador de planta duplicado"));
    levelIds.add(level.id);
  }
  for (const n of doc.nodes)
    if (n.levelId && !levelIds.has(n.levelId))
      throw Error(uiText("Una estancia referencia una planta ausente"));
  const viewIds = new Set<string>();
  for (const view of doc.views ?? []) {
    if (viewIds.has(view.id) || (view.roomId && !nodes.has(view.roomId)))
      throw Error(uiText("Vista duplicada o estancia ausente"));
    viewIds.add(view.id);
  }
  const shotIds = new Set<string>();
  for (const shot of doc.film?.shots ?? []) {
    if (shotIds.has(shot.id))
      throw Error(uiText("Identificadores de plano duplicados"));
    shotIds.add(shot.id);
    if (shot.targetId && !nodes.has(shot.targetId))
      throw Error(uiText("Un plano referencia un elemento ausente"));
    if (shot.preset === "path" && !shot.path)
      throw Error(uiText("Faltan los puntos del recorrido"));
    if (shot.preset === "saved" && !shot.camera)
      throw Error(uiText("Falta la cámara del plano guardado"));
  }
  const lightIds = new Set<string>();
  for (const light of doc.lights ?? []) {
    if (lightIds.has(light.id) || (light.roomId && !nodes.has(light.roomId)))
      throw Error(uiText("Luminaria duplicada o estancia ausente"));
    lightIds.add(light.id);
  }
  for (const n of doc.nodes) {
    if (n.roomConfig) validateRoomShape(n.roomConfig);
    if (n.audio && !doc.resources[n.audio.asset])
      throw Error(uiText("Falta un recurso de audio"));
    if (!doc.resources[n.asset])
      throw Error(uiText("Falta un recurso del proyecto"));
    checkTextures(n, doc.resources);
    if (n.sourceBinding && !doc.resources[n.sourceBinding.revision])
      throw Error(uiText("Falta la revisión del archivo de origen"));
    let cursor: SceneNode | undefined = n;
    const visited = new Set<string>();
    while (cursor) {
      if (visited.has(cursor.id) || visited.size > LIMITS.ancestors)
        throw Error(uiText("Jerarquía cíclica o demasiado profunda"));
      visited.add(cursor.id);
      if (cursor.parentId && !nodes.has(cursor.parentId))
        throw Error(uiText("Padre inexistente"));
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
      throw Error(uiText("Opción inválida"));
    options.add(o.id);
    for (const value of o.values)
      for (const target of [
        ...(value.showNodes ?? []),
        ...(value.hideNodes ?? []),
      ])
        if (!nodes.has(target))
          throw Error(uiText("Una variante referencia un nodo ausente"));
    if (
      Object.hasOwn(doc.selections, o.id) &&
      !o.values.some((v) => v.id === doc.selections[o.id])
    )
      throw Error(uiText("Selección inválida"));
  }
  syncArchitecture(doc, true);
  refreshMeasurementPoints(doc);
  return doc;
}
/** Maps can hold unknown fields, but the store demands a resource in each. */
export function checkTextures(node: SceneNode, resources: Project["resources"]) {
  for (const material of Object.values(node.materials))
    for (const hash of Object.values(material.maps ?? {}))
      if (typeof hash !== "string" || !Object.hasOwn(resources, hash))
        throw Error(uiText("Falta una textura del material"));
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
  if (!match) throw Error(uiText("Escribe una medida, por ejemplo 2,20 m"));
  const n =
    Number(match[1].replace(",", ".")) /
    (match[2]?.toLowerCase() === "cm"
      ? 100
      : match[2]?.toLowerCase() === "mm"
        ? 1000
        : 1);
  if (!Number.isFinite(n)) throw Error(uiText("Medida inválida"));
  return n;
}
export function frameCount(duration: number, fps: number) {
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 180 ||
    ![24, 25, 30, 60].includes(fps)
  )
    throw Error(uiText("Duración o FPS fuera de rango"));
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
