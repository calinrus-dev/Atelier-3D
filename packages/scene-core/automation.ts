import { t as uiText } from "../i18n";
import { cloneData } from "../document/clone";
import { z } from "zod";
import { Matrix4, Mesh, Vector3, type Object3D } from "three";
import { materialSchema, validateProject, type Project } from "../document";
import { descendants } from "../document";
import { transformLocked } from "../document/selection";
import { validatePlacement } from "./constraints";
const id = z.string().min(1).max(180),
  vector = z.tuple([
    z.number().finite().min(-1000).max(1000),
    z.number().finite().min(-1000).max(1000),
    z.number().finite().min(-1000).max(1000),
  ]);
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
            })
            .strict(),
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
      const object = map.get(node.id),
        count =
          object instanceof Mesh
            ? Array.isArray(object.material)
              ? object.material.length
              : 1
            : 0;
      if (op.slot >= count)
        throw Error(uiText("El nodo no tiene ese material"));
      node.materials[op.slot] = { ...node.materials[op.slot], ...op.value };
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
