import { t as uiText } from "../i18n";
import { cloneData } from "../document/clone";
import { z } from "zod";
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
  materialSchema,
  validateProject,
  type MaterialEdit,
  type Project,
  type SceneNode,
} from "../document";
import { descendants } from "../document";
import { transformLocked } from "../document/selection";
import { validatePlacement } from "./constraints";
import { hasShear } from "./index";
const id = z.string().min(1).max(180),
  vector = z.tuple([
    z.number().finite().min(-1000).max(1000),
    z.number().finite().min(-1000).max(1000),
    z.number().finite().min(-1000).max(1000),
  ]);
export const poseSchema = z.object({
  position: vector.optional(),
  yaw: z.number().min(-360).max(360).optional(),
  scale: z.number().min(0.01).max(100).optional(),
});
export function localPoseMatrix(
  matrix: number[],
  pose: z.infer<typeof poseSchema>,
) {
  const position = new Vector3(),
    rotation = new Quaternion(),
    scale = new Vector3();
  const source = new Matrix4().fromArray(matrix);
  if (pose.yaw === undefined && pose.scale === undefined)
    return pose.position
      ? source.setPosition(...pose.position).toArray()
      : [...matrix];
  if (hasShear(source) || Math.abs(source.determinant()) < 1e-12)
    throw Error(
      uiText(
        "La matriz importada admite traslación pero no puede descomponerse para ajustar giro o escala.",
      ),
    );
  source.decompose(position, rotation, scale);
  if (pose.position) position.fromArray(pose.position);
  if (pose.yaw !== undefined) {
    const angles = new Euler().setFromQuaternion(rotation, "YXZ");
    angles.y = MathUtils.degToRad(pose.yaw);
    rotation.setFromEuler(angles);
  }
  if (pose.scale !== undefined) scale.setScalar(pose.scale);
  return source.compose(position, rotation, scale).toArray();
}

export function applyNodeMaterial(
  node: SceneNode,
  object: Object3D | undefined,
  slot: number,
  patch: MaterialEdit,
  replace = false,
) {
  if (
    !(object instanceof Mesh) ||
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= (Array.isArray(object.material) ? object.material.length : 1)
  )
    throw Error(uiText("El nodo no tiene ese material"));
  node.materials[slot] = replace
    ? cloneData(patch)
    : { ...node.materials[slot], ...patch };
}
export const transactionSchema = z
  .object({
    version: z.literal(1),
    operations: z
      .array(
        z.discriminatedUnion("type", [
          z
            .object({
              type: z.literal("rename"),
              id,
              name: z.string().trim().min(1).max(180),
            })
            .strict(),
          z
            .object({
              type: z.literal("move"),
              id,
              delta: vector,
              unit: z.enum(["m", "cm", "mm", "in", "ft"]),
              space: z.enum(["world", "parent"]),
            })
            .strict(),
          z
            .object({
              type: z.literal("material"),
              id,
              slot: z.number().int().min(0).max(128),
              value: materialSchema.strict(),
              /** A whole finish instead of a patch over the current one. */
              replace: z.boolean().optional(),
            })
            .strict(),
          poseSchema.extend({ type: z.literal("transform"), id }).strict(),
        ]),
      )
      .min(1)
      .max(100),
  })
  .strict();
export type EditorTransaction = z.infer<typeof transactionSchema>;
export function applyEditorTransaction(
  doc: Project,
  input: unknown,
  map: Map<string, Object3D>,
) {
  const transaction = transactionSchema.parse(input),
    next = cloneData(doc),
    changed = new Set<string>(),
    moved = new Set<string>();
  const world = (id: string | null): Matrix4 => {
    const n = next.nodes.find((n) => n.id === id);
    return n
      ? world(n.parentId).multiply(new Matrix4().fromArray(n.matrix))
      : new Matrix4();
  };
  for (const op of transaction.operations) {
    const node = next.nodes.find((n) => n.id === op.id);
    if (!node) throw Error(uiText("No existe el nodo {0}", [op.id]));
    changed.add(node.id);
    if (op.type === "rename") node.name = op.name;
    else if (op.type === "material") {
      applyNodeMaterial(node, map.get(node.id), op.slot, op.value, op.replace);
    } else {
      if (transformLocked(next.nodes, node.id))
        throw Error(uiText("El nodo está bloqueado"));
      if (node.roomConfig)
        throw Error(
          uiText("Mueve las estancias desde las herramientas de arquitectura."),
        );
      for (const id of moved)
        if (
          id !== node.id &&
          (descendants(next.nodes, id).has(node.id) ||
            descendants(next.nodes, node.id).has(id))
        )
          throw Error(
            uiText(
              "Mueve el conjunto o sus partes en transacciones separadas.",
            ),
          );
      moved.add(node.id);
      if (op.type === "transform") {
        node.matrix = localPoseMatrix(node.matrix, op);
        continue;
      }
      const multiplier = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 }[
          op.unit
        ],
        delta = new Vector3(...op.delta).multiplyScalar(multiplier),
        parent = world(node.parentId),
        local = new Matrix4().fromArray(node.matrix),
        translation = new Matrix4().makeTranslation(delta);
      node.matrix = (
        op.space === "world"
          ? parent
              .clone()
              .invert()
              .multiply(translation)
              .multiply(parent)
              .multiply(local)
          : translation.multiply(local)
      ).toArray();
    }
  }
  const matrices = Object.fromEntries(
    [...moved].map((id) => [id, next.nodes.find((n) => n.id === id)!.matrix]),
  );
  if (moved.size) validatePlacement(doc, map, matrices);
  return { document: validateProject(next), changed: [...changed] };
}
