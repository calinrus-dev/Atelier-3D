import { t as uiText } from "../i18n";
import { z } from "zod";
import {
  Box3,
  Euler,
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Object3D,
} from "three";
import {
  descendants,
  type MaterialEdit,
  type Project,
  type SceneNode,
} from "../document";
import { cloneData } from "../document/clone";
import { shareUnchanged } from "../document/share";
import {
  architectureIds,
  furnitureSelection,
  roomRoots,
} from "../document/organization";
import { removeNodes, transformLocked } from "../document/selection";
import {
  applyEditorTransaction,
  headingDegrees,
  worldMatrix,
  type EditorTransaction,
} from "./automation";
import { createPlacementValidator } from "./constraints";
import { opticalMaterialPresets } from "./physical-material";
import { surfacePresets } from "./surfaces";

export type LiveTargetKind = "furniture" | "floor" | "wall" | "ceiling";
export interface LiveTarget {
  id: string;
  kind: LiveTargetKind;
  /** Architecture and locked pieces take finishes, but stay where they are. */
  movable: boolean;
}
export interface LiveFinishPreset {
  id: string;
  /** Spanish source text; translate when shown, the locale can change later. */
  label: string;
  swatch: string;
  targets: readonly LiveTargetKind[];
  patch: MaterialEdit;
}

const furniture = ["furniture"] as const;
const finish = (
  id: string,
  label: string,
  swatch: string,
  patch: MaterialEdit,
): LiveFinishPreset => ({
  id,
  label,
  swatch,
  targets: furniture,
  patch: { color: swatch, metalness: 0, ...patch },
});
const velvet = (id: string, label: string, swatch: string, sheen: string) =>
  finish(id, label, swatch, {
    surface: "velvet",
    roughness: 0.82,
    sheenColor: sheen,
    sheenRoughness: 0.52,
  });
const leather = (id: string, label: string, swatch: string) =>
  finish(id, label, swatch, {
    surface: "leather",
    tileSize: 0.15,
    roughness: 0.44,
    clearcoat: 0.3,
    clearcoatRoughness: 0.4,
  });
const lacquer = (id: string, label: string, swatch: string) =>
  finish(id, label, swatch, {
    surface: "smooth",
    roughness: 0.3,
    clearcoat: 0.5,
    clearcoatRoughness: 0.18,
  });
const metal = (id: string, label: string, swatch: string, roughness: number) =>
  finish(id, label, swatch, { surface: "smooth", roughness, metalness: 1 });
const paint = (
  id: string,
  label: string,
  swatch: string,
): LiveFinishPreset => ({
  id,
  label,
  swatch,
  targets: ["wall", "ceiling"],
  patch: { surface: "paint", color: swatch, roughness: 0.88, metalness: 0 },
});
const covering = (id: string, targets: LiveTargetKind[]): LiveFinishPreset => {
  const preset = surfacePresets.find((p) => p.id === id)!;
  return {
    id: "surface-" + id,
    label: preset.name,
    swatch: preset.color,
    targets,
    patch: {
      surface: preset.id,
      color: preset.color,
      roughness: preset.roughness,
      tileSize: preset.tileSize,
      metalness: 0,
    },
  };
};

/** A finish is the whole look of a surface: applying one replaces the last. */
export const LIVE_FINISHES: readonly LiveFinishPreset[] = [
  finish("linen", "Lino natural", "#d8cfc0", {
    surface: "linen",
    roughness: 0.9,
    sheenColor: "#e6dfd2",
    sheenRoughness: 0.72,
  }),
  finish("linen-grey", "Lino gris", "#9a9a96", {
    surface: "linen",
    roughness: 0.9,
    sheenColor: "#c8c8c4",
    sheenRoughness: 0.72,
  }),
  velvet("velvet-green", "Terciopelo verde", "#355e4b", "#6ca68a"),
  velvet("velvet-blue", "Terciopelo azul", "#2f4668", "#7d9cc8"),
  velvet("velvet-terracotta", "Terciopelo teja", "#a4523a", "#d99a80"),
  leather("cognac-leather", "Cuero coñac", "#8c4e2a"),
  leather("black-leather", "Cuero negro", "#3a3531"),
  finish("oak", "Roble natural", "#b88d5c", {
    surface: "oak",
    roughness: 0.56,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
  }),
  finish("walnut", "Nogal oscuro", "#5a3d2b", {
    surface: "oak",
    roughness: 0.48,
    clearcoat: 0.18,
    clearcoatRoughness: 0.35,
  }),
  lacquer("lacquer-white", "Laca blanca", "#f1efe9"),
  lacquer("lacquer-black", "Laca negra", "#1d1f21"),
  finish("marble", "Mármol claro", "#e9e6df", {
    surface: "marble",
    roughness: 0.16,
    clearcoat: 0.65,
    clearcoatRoughness: 0.1,
  }),
  metal("brushed-metal", "Metal cepillado", "#b8c0c8", 0.3),
  metal("brass", "Latón", "#c5a15a", 0.26),
  metal("black-metal", "Metal negro", "#2b2d30", 0.5),
  {
    id: "glass",
    label: "Cristal",
    swatch: "#cbe6ee",
    targets: furniture,
    patch: { ...opticalMaterialPresets.architecturalGlass, surface: "smooth" },
  },
  paint("paint-white", "Blanco roto", "#efece4"),
  paint("paint-sand", "Arena", "#d8c7ad"),
  paint("paint-sage", "Salvia", "#a3ae98"),
  paint("paint-clay", "Arcilla", "#bd8468"),
  paint("paint-blue", "Azul humo", "#7f93a3"),
  paint("paint-night", "Azul noche", "#2f3b4c"),
  covering("oak", ["floor"]),
  covering("parquet", ["floor"]),
  covering("terrazzo", ["floor"]),
  covering("tiles", ["floor", "wall"]),
  covering("marble", ["floor", "wall"]),
  covering("concrete", ["floor", "wall"]),
  covering("carpet", ["floor"]),
  covering("stone", ["floor", "wall"]),
  covering("plaster", ["wall", "ceiling"]),
  covering("brick", ["wall"]),
];
export const liveFinishesFor = (kind: LiveTargetKind) =>
  LIVE_FINISHES.filter((f) => f.targets.includes(kind));

/** Tint only: keeps the current texture, sheen and roughness. */
export const LIVE_COLORS: readonly string[] = [
  "#f4f1ea",
  "#d9cfbf",
  "#b5a48c",
  "#8a7862",
  "#5b4a3c",
  "#2b2927",
  "#c9c9c5",
  "#8d9396",
  "#4b5258",
  "#a9b79f",
  "#6f8567",
  "#355e4b",
  "#a7bccb",
  "#5f7f9b",
  "#2f4668",
  "#e0b9a4",
  "#c4714f",
  "#8a3b32",
  "#e3c26f",
  "#7a5c86",
];

const id = z.string().min(1).max(180),
  metres = z.number().finite().min(-1000).max(1000),
  part = z.string().min(1).max(360).optional();
/** Serializable contract shared by the headset, the web page and the editor. */
export const liveEditActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("rotate"),
    nodeId: id,
    deltaDegrees: z.number().finite().min(-360).max(360),
  }),
  z.object({ kind: z.literal("nudge"), nodeId: id, dx: metres, dz: metres }),
  z.object({
    kind: z.literal("place"),
    nodeId: id,
    /** Always world: position in metres, yaw in degrees about world up. */
    space: z.literal("world"),
    position: z.tuple([metres, metres, metres]),
    yaw: z.number().finite().min(-360).max(360),
  }),
  z.object({ kind: z.literal("finish"), nodeId: id, finishId: id, part }),
  z.object({
    kind: z.literal("color"),
    nodeId: id,
    color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    part,
  }),
  z.object({ kind: z.literal("restore"), nodeId: id, part }),
  z.object({ kind: z.literal("hide"), nodeId: id }),
  z.object({ kind: z.literal("swap"), nodeId: id, replacementId: id }),
]);
export type LiveEditAction = z.infer<typeof liveEditActionSchema>;

export function editableFurnitureId(
  doc: Project,
  rawId: string,
): string | null {
  const targetId = furnitureSelection(doc.nodes, rawId) ?? rawId;
  const node = doc.nodes.find((n) => n.id === targetId);
  if (!node || node.roomConfig || node.surfaceRole) return null;
  if (roomRoots(doc.nodes).some((r) => r.id === node.id)) return null;
  if (architectureIds(doc.nodes).has(node.id)) return null;
  if (transformLocked(doc.nodes, node.id)) return null;
  return node.id;
}

/** What pointing at a mesh means: a whole piece, or one floor, wall or ceiling. */
export function liveTarget(
  doc: Project,
  rawId: string,
  map: Map<string, Object3D>,
): LiveTarget | null {
  const movable = editableFurnitureId(doc, rawId);
  if (movable) return { id: movable, kind: "furniture", movable: true };
  const node = doc.nodes.find((n) => n.id === rawId);
  if (!node || node.roomConfig || node.referenceImage) return null;
  if (!architectureIds(doc.nodes).has(node.id)) {
    const root = furnitureSelection(doc.nodes, rawId) ?? rawId;
    if (roomRoots(doc.nodes).some((r) => r.id === root)) return null;
    return { id: root, kind: "furniture", movable: false };
  }
  const object = map.get(node.id);
  if (!(object instanceof Mesh)) return null;
  const surface = (kind: LiveTargetKind) => ({
    id: node.id,
    kind,
    movable: false,
  });
  switch (node.surfaceRole) {
    case "floor":
    case "ceiling":
      return surface(node.surfaceRole);
    case "door":
    case "stairs":
      return surface("furniture");
    case undefined: {
      // Imported rooms carry no roles; a slab is wider than it is tall.
      const size = new Box3().setFromObject(object);
      const extent = size.getSize(new Vector3());
      if (extent.y > Math.min(extent.x, extent.z) * 0.6) return surface("wall");
      return surface(size.min.y < 1.2 ? "floor" : "ceiling");
    }
    default:
      return surface("wall");
  }
}

export interface LivePart {
  key: string;
  label: string;
  slots: { id: string; slot: number }[];
}
const partNames: [RegExp, string][] = [
  [/cushion|pillow|coj[ií]n/i, "Cojines"],
  [/\blegs?\b|legs?_|patas?|\bfeet\b|\bfoot\b/i, "Patas"],
  [
    /fabric|linen|lino|velvet|carpet|textil|tela|tapic|cloth|upholst|leather|cuero/i,
    "Tapicería",
  ],
  [/wood|oak|walnut|roble|nogal|madera|pine|timber/i, "Madera"],
  [/glass|cristal|vidrio/i, "Cristal"],
  [/metal|brass|steel|chrome|iron|lat[oó]n|acero|gold/i, "Metal"],
  [/marble|stone|m[aá]rmol|piedra/i, "Piedra"],
  [/lamp|shade|pantalla/i, "Pantalla"],
  [/plant|leaf|leaves|hoja/i, "Planta"],
];
const partName = (text: string) => {
  const name = partNames.find(([pattern]) => pattern.test(text))?.[1];
  return name && uiText(name);
};
const slotKey = (mesh: Mesh, id: string, slot: number) => {
  const material = Array.isArray(mesh.material)
    ? mesh.material[slot]
    : mesh.material;
  // Material names survive cloning, publishing and in-place finish changes.
  return material?.name.trim() || `${id}:${slot}`;
};
/** Surfaces that share a material change together: every leg, every cushion. */
export function liveParts(
  doc: Project,
  rootId: string,
  map: Map<string, Object3D>,
): LivePart[] {
  const parts = new Map<string, LivePart & { names: string[] }>();
  const ids = architectureIds(doc.nodes).has(rootId)
    ? new Set([rootId])
    : descendants(doc.nodes, rootId);
  for (const node of doc.nodes) {
    if (!ids.has(node.id)) continue;
    const mesh = map.get(node.id);
    if (!(mesh instanceof Mesh)) continue;
    const count = Array.isArray(mesh.material) ? mesh.material.length : 1;
    for (let slot = 0; slot < count; slot++) {
      const key = slotKey(mesh, node.id, slot);
      const entry = parts.get(key) ?? { key, label: "", slots: [], names: [] };
      entry.slots.push({ id: node.id, slot });
      entry.names.push(node.name);
      parts.set(key, entry);
    }
  }
  const used = new Map<string, number>();
  return [...parts.values()].map(({ names, ...entry }, index) => {
    const byMesh = new Set(names.map(partName));
    const own = entry.key.includes(":") ? "" : entry.key.replace(/[_-]+/g, " ");
    const base =
      (byMesh.size === 1 ? [...byMesh][0] : undefined) ??
      partName(own) ??
      (own ||
        (names.length === 1 && names[0]) ||
        uiText("Parte {0}", [index + 1]));
    const repeat = (used.get(base) ?? 0) + 1;
    used.set(base, repeat);
    return { ...entry, label: repeat > 1 ? `${base} ${repeat}` : base };
  });
}
/** The part under a ray hit, so the panel opens on what was pointed at. */
export function livePartAt(
  hit: { object: Object3D; face?: { materialIndex: number } | null },
  map: Map<string, Object3D>,
): string | undefined {
  let object: Object3D | null = hit.object;
  while (object && map.get(object.userData.atelierId) !== object)
    object = object.parent;
  if (!(object instanceof Mesh)) return undefined;
  const slot = Array.isArray(object.material)
    ? (hit.face?.materialIndex ?? 0)
    : 0;
  return slotKey(object, object.userData.atelierId, slot);
}

export function currentNodeYawDegrees(node: SceneNode): number {
  const pos = new Vector3();
  const rot = new Quaternion();
  const scale = new Vector3();
  new Matrix4().fromArray(node.matrix).decompose(pos, rot, scale);
  return MathUtils.radToDeg(new Euler().setFromQuaternion(rot, "YXZ").y);
}
const wrapDegrees = (angle: number) =>
  ((((angle + 180) % 360) + 360) % 360) - 180;

function movable(doc: Project, rawId: string, message: string) {
  const targetId = editableFurnitureId(doc, rawId);
  if (!targetId) throw Error(message);
  return doc.nodes.find((n) => n.id === targetId)!;
}
/** Turning a sofa against a wall, or swapping it for a deeper one, eases it off
 * the wall instead of refusing. Throws the first reason when nothing fits.
 * `matrix` is local to `parent`; the search runs on the floor, in metres. */
export function settle(
  validate: (matrices: Record<string, number[]>) => void,
  nodeId: string,
  matrix: Matrix4,
  parent = new Matrix4(),
  reach = 0.7,
) {
  let reason: unknown;
  const attempt = (candidate: Matrix4) => {
    try {
      validate({ [nodeId]: candidate.toArray() });
      return true;
    } catch (error) {
      reason ??= error;
      return false;
    }
  };
  if (attempt(matrix)) return matrix;
  const world = parent.clone().multiply(matrix),
    inverse = parent.clone().invert(),
    // Search along the axes of the room, square to its walls.
    heading = new Matrix4().makeRotationY(
      MathUtils.degToRad(headingDegrees(parent)),
    );
  for (let radius = 0.05; radius <= reach; radius += radius < 0.3 ? 0.05 : 0.1)
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4,
        offset = new Vector3(Math.cos(angle), 0, Math.sin(angle))
          .multiplyScalar(radius)
          .applyMatrix4(heading),
        candidate = new Matrix4()
          .makeTranslation(offset)
          .multiply(world)
          .premultiply(inverse);
      if (attempt(candidate)) return candidate;
    }
  throw reason;
}
const poseTransaction = (
  nodeId: string,
  position: Vector3,
  yaw: number,
): EditorTransaction => ({
  version: 1,
  operations: [
    {
      type: "transform",
      id: nodeId,
      space: "world",
      position: position.toArray(),
      yaw: wrapDegrees(yaw),
    },
  ],
});

/** Rotate a furniture piece about world up through its own centre, never about a
 * stray origin or the up axis of an imported parent. */
export function rotateNodeLive(
  doc: Project,
  rawId: string,
  deltaDegrees: number,
  map: Map<string, Object3D>,
): Project {
  const node = movable(
    doc,
    rawId,
    uiText("El elemento seleccionado no se puede girar."),
  );
  const parent = worldMatrix(doc.nodes, node.parentId),
    world = parent.clone().multiply(new Matrix4().fromArray(node.matrix)),
    pivot = new Vector3().setFromMatrixPosition(world),
    object = map.get(node.id);
  if (object) {
    object.updateWorldMatrix(true, true);
    const bounds = new Box3().setFromObject(object);
    if (!bounds.isEmpty()) {
      const center = bounds.getCenter(new Vector3());
      // An animated parent is away from its authored place in the live scene.
      if (object.parent) object.parent.worldToLocal(center);
      center.applyMatrix4(parent);
      pivot.set(center.x, pivot.y, center.z);
    }
  }
  const turned = new Matrix4()
    .makeTranslation(pivot)
    .multiply(new Matrix4().makeRotationY(MathUtils.degToRad(deltaDegrees)))
    .multiply(new Matrix4().makeTranslation(pivot.clone().negate()))
    .multiply(world);
  const settled = settle(
    createPlacementValidator(doc, map),
    node.id,
    turned.clone().premultiply(parent.clone().invert()),
    parent,
  ).premultiply(parent);
  return applyEditorTransaction(
    doc,
    poseTransaction(
      node.id,
      new Vector3().setFromMatrixPosition(settled),
      headingDegrees(turned),
    ),
    map,
  ).document;
}

/** Move a furniture node along the floor plane with placement validation. */
export function nudgeNodeLive(
  doc: Project,
  rawId: string,
  dx: number,
  dz: number,
  map: Map<string, Object3D>,
): Project {
  const node = movable(
    doc,
    rawId,
    uiText("El elemento seleccionado no se puede mover."),
  );
  return applyEditorTransaction(
    doc,
    {
      version: 1,
      operations: [
        {
          type: "move",
          id: node.id,
          delta: [dx, 0, dz],
          unit: "m",
          space: "world",
        },
      ],
    },
    map,
  ).document;
}

/** Drop a dragged piece at an exact world pose, validated like any other edit. */
export function placeNodeLive(
  doc: Project,
  rawId: string,
  position: readonly [number, number, number],
  yaw: number,
  map: Map<string, Object3D>,
): Project {
  const node = movable(
    doc,
    rawId,
    uiText("El elemento seleccionado no se puede mover."),
  );
  return applyEditorTransaction(
    doc,
    poseTransaction(node.id, new Vector3(...position), yaw),
    map,
  ).document;
}

function targetSlots(
  doc: Project,
  rawId: string,
  map: Map<string, Object3D>,
  partKey?: string,
) {
  const target = liveTarget(doc, rawId, map);
  const parts = target ? liveParts(doc, target.id, map) : [];
  const slots = parts
    .filter((p) => !partKey || p.key === partKey)
    .flatMap((p) => p.slots);
  if (!target || !slots.length)
    throw Error(
      uiText("No hay superficies editables en la pieza seleccionada."),
    );
  return { target, slots };
}
function dressSlots(
  doc: Project,
  slots: LivePart["slots"],
  value: (current: MaterialEdit | undefined) => MaterialEdit,
  map: Map<string, Object3D>,
) {
  let next = doc;
  // The transaction schema caps each batch; the result is still one commit.
  for (let start = 0; start < slots.length; start += 100)
    next = applyEditorTransaction(
      next,
      {
        version: 1,
        operations: slots.slice(start, start + 100).map(({ id, slot }) => ({
          type: "material",
          id,
          slot,
          replace: true,
          value: value(
            next.nodes.find((n) => n.id === id)?.materials[String(slot)],
          ),
        })),
      },
      map,
    ).document;
  return next;
}

/** Dress one part, or the whole piece when no part is given. */
export function applyLiveFinish(
  doc: Project,
  rawId: string,
  finishId: string,
  map: Map<string, Object3D>,
  partKey?: string,
): Project {
  const preset = LIVE_FINISHES.find((f) => f.id === finishId);
  if (!preset) throw Error(uiText("Acabado desconocido: {0}", [finishId]));
  const { slots } = targetSlots(doc, rawId, map, partKey);
  // Replacing also drops the previous supplier line and custom texture: they
  // described the old finish.
  return dressSlots(doc, slots, () => cloneData(preset.patch), map);
}
export function applyLiveColor(
  doc: Project,
  rawId: string,
  color: string,
  map: Map<string, Object3D>,
  partKey?: string,
): Project {
  const { slots } = targetSlots(doc, rawId, map, partKey);
  return dressSlots(
    doc,
    slots,
    (current) => {
      const next = { ...current, color };
      delete next.supply;
      return next;
    },
    map,
  );
}

/** One entry point for every host. Swaps need assets, so hosts resolve those.
 * Whatever the edit does not touch keeps its identity. */
export function applyLiveEdit(
  doc: Project,
  input: LiveEditAction,
  map: Map<string, Object3D>,
  /** The authored state that "restore" goes back to. */
  base: Project = doc,
): Project {
  return shareUnchanged(doc, edited(doc, input, map, base));
}
function edited(
  doc: Project,
  input: LiveEditAction,
  map: Map<string, Object3D>,
  base: Project,
): Project {
  const action = liveEditActionSchema.parse(input);
  switch (action.kind) {
    case "rotate":
      return rotateNodeLive(doc, action.nodeId, action.deltaDegrees, map);
    case "nudge":
      return nudgeNodeLive(doc, action.nodeId, action.dx, action.dz, map);
    case "place":
      return placeNodeLive(
        doc,
        action.nodeId,
        action.position,
        action.yaw,
        map,
      );
    case "finish":
      return applyLiveFinish(
        doc,
        action.nodeId,
        action.finishId,
        map,
        action.part,
      );
    case "color":
      return applyLiveColor(doc, action.nodeId, action.color, map, action.part);
    case "restore": {
      const { slots } = targetSlots(doc, action.nodeId, map, action.part);
      const next = cloneData(doc);
      for (const { id, slot } of slots) {
        const node = next.nodes.find((n) => n.id === id)!,
          key = String(slot),
          original = base.nodes.find((n) => n.id === id)?.materials[key];
        if (base !== doc && original) node.materials[key] = cloneData(original);
        else delete node.materials[key];
      }
      return next;
    }
    case "hide": {
      const node = movable(
        doc,
        action.nodeId,
        uiText("El elemento seleccionado no se puede ocultar."),
      );
      const next = cloneData(doc);
      next.nodes.find((n) => n.id === node.id)!.visible = false;
      return next;
    }
    case "swap":
      throw Error(uiText("Esta vista no incluye piezas de sustitución."));
  }
}

/** Replace a furniture root in place. The incoming graph keeps its hierarchy,
 * inner transforms and real size; the outgoing piece only lends its place. */
export function swapFurnitureLive(
  doc: Project,
  rawId: string,
  replacement: { nodes: SceneNode[]; resources?: Project["resources"] },
): { document: Project; newRootId: string } {
  const roots = replacement.nodes.filter((n) => !n.parentId);
  if (roots.length !== 1)
    throw Error(
      uiText(
        "Para sustituir, guarda la selección como una única pieza o grupo.",
      ),
    );
  const next = cloneData(doc);
  const old = next.nodes.find((n) => n.id === rawId);
  if (!old)
    throw Error(uiText("El elemento seleccionado no se puede sustituir."));
  removeNodes(
    next,
    [...descendants(next.nodes, old.id)].filter((id) => id !== old.id),
  );
  next.nodes = next.nodes.filter((n) => n.id !== old.id);
  // Variants of the old piece point at surfaces that no longer exist.
  next.options = next.options.filter((o) => o.nodeId !== old.id);
  next.selections = Object.fromEntries(
    Object.entries(next.selections).filter(([id]) =>
      next.options.some((o) => o.id === id),
    ),
  );
  const mapping = new Map(
    replacement.nodes.map((n) => [
      n.id,
      n.id === roots[0].id ? old.id : crypto.randomUUID(),
    ]),
  );
  const position = new Vector3(),
    rotation = new Quaternion(),
    size = new Vector3().setFromMatrixScale(
      new Matrix4().fromArray(roots[0].matrix),
    );
  new Matrix4()
    .fromArray(old.matrix)
    .decompose(position, rotation, new Vector3());
  next.nodes.push(
    ...replacement.nodes.map((n) => ({
      ...cloneData(n),
      id: mapping.get(n.id)!,
      parentId: n.parentId ? mapping.get(n.parentId)! : old.parentId,
      ...(n.parentId
        ? {}
        : {
            matrix: new Matrix4().compose(position, rotation, size).toArray(),
            visible: old.visible,
            published: old.published,
            levelId: old.levelId ?? n.levelId,
          }),
    })),
  );
  Object.assign(next.resources, replacement.resources);
  return { document: next, newRootId: old.id };
}
