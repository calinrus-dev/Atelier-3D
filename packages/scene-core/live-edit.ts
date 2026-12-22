import {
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
import {
  architectureIds,
  furnitureSelection,
  roomRoots,
} from "../document/organization";
import { transformLocked } from "../document/selection";
import { applyEditorTransaction } from "./automation";
import { opticalMaterialPresets } from "./physical-material";

export interface LiveFinishPreset {
  id: string;
  label: string;
  swatch: string;
  patch: MaterialEdit;
}

export const LIVE_FINISHES: readonly LiveFinishPreset[] = [
  {
    id: "linen",
    label: "Lino natural",
    swatch: "#d8cfc0",
    patch: {
      color: "#d8cfc0",
      roughness: 0.88,
      metalness: 0,
      transmission: 0,
      clearcoat: 0,
      sheenColor: "#e6dfd2",
      sheenRoughness: 0.72,
      liquid: { enabled: false },
    },
  },
  {
    id: "velvet-green",
    label: "Terciopelo verde",
    swatch: "#355e4b",
    patch: {
      color: "#355e4b",
      roughness: 0.82,
      metalness: 0,
      transmission: 0,
      clearcoat: 0,
      sheenColor: "#6ca68a",
      sheenRoughness: 0.52,
      liquid: { enabled: false },
    },
  },
  {
    id: "cognac-leather",
    label: "Cuero coñac",
    swatch: "#8c4e2a",
    patch: {
      color: "#8c4e2a",
      roughness: 0.42,
      metalness: 0,
      transmission: 0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.38,
      sheenColor: "#000000",
      liquid: { enabled: false },
    },
  },
  {
    id: "oak",
    label: "Roble natural",
    swatch: "#b88d5c",
    patch: {
      color: "#b88d5c",
      roughness: 0.56,
      metalness: 0,
      transmission: 0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.45,
      sheenColor: "#000000",
      liquid: { enabled: false },
    },
  },
  {
    id: "walnut",
    label: "Nogal oscuro",
    swatch: "#5a3d2b",
    patch: {
      color: "#5a3d2b",
      roughness: 0.48,
      metalness: 0,
      transmission: 0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.35,
      sheenColor: "#000000",
      liquid: { enabled: false },
    },
  },
  {
    id: "marble",
    label: "Mármol claro",
    swatch: "#e9e6df",
    patch: {
      color: "#e9e6df",
      roughness: 0.16,
      metalness: 0,
      transmission: 0,
      clearcoat: 0.65,
      clearcoatRoughness: 0.1,
      sheenColor: "#000000",
      liquid: { enabled: false },
    },
  },
  {
    id: "brushed-metal",
    label: "Metal cepillado",
    swatch: "#b8c0c8",
    patch: {
      color: "#b8c0c8",
      roughness: 0.24,
      metalness: 1,
      transmission: 0,
      clearcoat: 0,
      anisotropy: 0.75,
      sheenColor: "#000000",
      liquid: { enabled: false },
    },
  },
  {
    id: "glass",
    label: "Cristal",
    swatch: "#cbe6ee",
    patch: opticalMaterialPresets.architecturalGlass,
  },
  {
    id: "water",
    label: "Agua clara",
    swatch: "#7dd4e4",
    patch: opticalMaterialPresets.clearWater,
  },
];

export type LiveEditAction =
  | { kind: "rotate"; nodeId: string; deltaDegrees: number }
  | { kind: "nudge"; nodeId: string; dx: number; dz: number }
  | { kind: "finish"; nodeId: string; finishId: string }
  | { kind: "swap"; nodeId: string; replacementId: string };

export function editableFurnitureId(doc: Project, rawId: string): string | null {
  const targetId = furnitureSelection(doc.nodes, rawId) ?? rawId;
  const node = doc.nodes.find((n) => n.id === targetId);
  if (!node || node.roomConfig || node.surfaceRole) return null;
  if (roomRoots(doc.nodes).some((r) => r.id === node.id)) return null;
  if (architectureIds(doc.nodes).has(node.id)) return null;
  if (transformLocked(doc.nodes, node.id)) return null;
  return node.id;
}

export function currentNodeYawDegrees(node: SceneNode): number {
  const pos = new Vector3();
  const rot = new Quaternion();
  const scale = new Vector3();
  new Matrix4().fromArray(node.matrix).decompose(pos, rot, scale);
  return MathUtils.radToDeg(new Euler().setFromQuaternion(rot, "YXZ").y);
}

/** Rotate a furniture node in place via the shared atomic editor transaction contract. */
export function rotateNodeLive(
  doc: Project,
  rawId: string,
  deltaDegrees: number,
  map: Map<string, Object3D>,
): Project {
  const targetId = editableFurnitureId(doc, rawId);
  if (!targetId) throw Error("El elemento seleccionado no se puede girar.");
  const node = doc.nodes.find((n) => n.id === targetId)!;
  const rawYaw = currentNodeYawDegrees(node) + deltaDegrees;
  const normalized = ((((rawYaw + 180) % 360) + 360) % 360) - 180;
  return applyEditorTransaction(
    doc,
    {
      version: 1,
      operations: [{ type: "transform", id: targetId, yaw: normalized }],
    },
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
  const targetId = editableFurnitureId(doc, rawId);
  if (!targetId) throw Error("El elemento seleccionado no se puede mover.");
  return applyEditorTransaction(
    doc,
    {
      version: 1,
      operations: [
        {
          type: "move",
          id: targetId,
          delta: [dx, 0, dz],
          unit: "m",
          space: "world",
        },
      ],
    },
    map,
  ).document;
}

/** Apply a live finish preset to every editable mesh slot belonging to a furniture item. */
export function applyLiveFinish(
  doc: Project,
  rawId: string,
  finishId: string,
  map: Map<string, Object3D>,
): Project {
  const finish = LIVE_FINISHES.find((f) => f.id === finishId);
  if (!finish) throw Error(`Acabado desconocido: ${finishId}`);
  const rootId = furnitureSelection(doc.nodes, rawId) ?? rawId;
  const ids = descendants(doc.nodes, rootId);
  const operations: {
    type: "material";
    id: string;
    slot: number;
    value: MaterialEdit;
  }[] = [];

  for (const id of ids) {
    const obj = map.get(id);
    if (!(obj instanceof Mesh)) continue;
    const count = Array.isArray(obj.material) ? obj.material.length : 1;
    for (let slot = 0; slot < count; slot++) {
      operations.push({
        type: "material",
        id,
        slot,
        value: finish.patch,
      });
      if (operations.length >= 100) break;
    }
    if (operations.length >= 100) break;
  }

  if (!operations.length)
    throw Error("No hay mallas editables en la pieza seleccionada.");

  return applyEditorTransaction(
    doc,
    { version: 1, operations },
    map,
  ).document;
}

export interface SwapReplacement {
  asset: string;
  name: string;
  catalogId?: string;
  nodes: Omit<SceneNode, "id" | "parentId">[];
}

/** Replace a furniture root in place while preserving room parent, position, and orientation. */
export function swapFurnitureLive(
  doc: Project,
  rawId: string,
  replacement: SwapReplacement,
): { document: Project; newRootId: string } {
  const targetId = editableFurnitureId(doc, rawId);
  if (!targetId) throw Error("El elemento seleccionado no se puede sustituir.");
  if (!replacement.nodes.length)
    throw Error("La pieza de sustitución no contiene nodos.");

  const next = cloneData(doc);
  const target = next.nodes.find((n) => n.id === targetId);
  if (!target) throw Error("No existe la pieza seleccionada.");

  const removeIds = descendants(next.nodes, targetId);
  const preservedParent = target.parentId;
  const preservedMatrix = [...target.matrix];
  const preservedLevel = target.levelId;

  next.nodes = next.nodes.filter((n) => !removeIds.has(n.id));

  const newRootId = targetId;
  const rootTemplate = replacement.nodes[0];
  next.nodes.push({
    ...cloneData(rootTemplate),
    id: newRootId,
    parentId: preservedParent,
    name: replacement.name,
    asset: replacement.asset,
    catalogId: replacement.catalogId ?? rootTemplate.catalogId,
    matrix: preservedMatrix,
    levelId: preservedLevel ?? rootTemplate.levelId,
  });

  for (let i = 1; i < replacement.nodes.length; i++) {
    const child = cloneData(replacement.nodes[i]);
    next.nodes.push({
      ...child,
      id: `${newRootId}:part:${i}`,
      parentId: newRootId,
      asset: replacement.asset,
      levelId: preservedLevel ?? child.levelId,
    });
  }

  return { document: next, newRootId };
}
