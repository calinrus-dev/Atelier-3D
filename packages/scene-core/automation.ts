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
  type MaterialEdit,
  type Project,
  type SceneNode,
} from "../document";
import { descendants } from "../document";
import { transformLocked } from "../document/selection";
import {
  CommandError,
  createRegistry,
  defineCommand,
  refusing,
  targetNode,
  type Caller,
} from "./commands";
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
/** Pose in the units and axes of the parent. See worldPoseMatrix for metres. */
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
export function worldMatrix(nodes: SceneNode[], id: string | null): Matrix4 {
  const node = nodes.find((n) => n.id === id);
  return node
    ? worldMatrix(nodes, node.parentId).multiply(
        new Matrix4().fromArray(node.matrix),
      )
    : new Matrix4();
}
/** Heading about world up, in degrees. It grows by exactly the angle a matrix is
 * turned about +Y, also when the matrix is mirrored, sheared or Z-up. */
export function headingDegrees(world: Matrix4) {
  const x = new Vector3().setFromMatrixColumn(world, 0).normalize(),
    z = new Vector3().setFromMatrixColumn(world, 2).normalize();
  return MathUtils.radToDeg(
    // A Z-up piece points its Z axis at the ceiling: read its X axis instead.
    Math.hypot(z.x, z.z) > 1e-3 ? Math.atan2(z.x, z.z) : Math.atan2(-x.z, x.x),
  );
}
/** Pose in world metres and degrees about world up (+Y), as a local matrix.
 * The piece only turns and moves: tilt, size and mirroring are kept. */
export function worldPoseMatrix(
  matrix: number[],
  parent: Matrix4,
  pose: Pick<z.infer<typeof poseSchema>, "position" | "yaw">,
) {
  const world = parent.clone().multiply(new Matrix4().fromArray(matrix)),
    position = new Vector3().setFromMatrixPosition(world);
  if (pose.position) position.fromArray(pose.position);
  if (pose.yaw !== undefined)
    world.premultiply(
      new Matrix4().makeRotationY(
        MathUtils.degToRad(pose.yaw - headingDegrees(world)),
      ),
    );
  return world
    .setPosition(position)
    .premultiply(parent.clone().invert())
    .toArray();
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
const transformInput = poseSchema
  .extend({
    id,
    /** "world": metres and world up. By default, the parent's units and axes. */
    space: z.enum(["world", "parent"]).optional(),
  })
  .strict()
  .refine((op) => op.space !== "world" || op.scale === undefined, {
    path: ["scale"],
    message: "La escala solo se admite en el espacio del padre",
  });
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
          transformInput.extend({ type: z.literal("transform") }),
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
  caller: Caller = { scope: "author" },
) {
  const transaction = refusing(() => transactionSchema.parse(input));
  const calls = transaction.operations.map(({ type, ...input }) => ({
    command: type === "material" ? "material.set" : `object.${type}`,
    version: transaction.version,
    input,
  }));
  const plan = editorCommands.prepare(doc, calls, {
    ...caller,
    scene: map,
    checkPlacement: (matrices) => validatePlacement(doc, map, matrices),
  });
  return editorCommands.commit(plan, doc);
}
const [renameOp, moveOp, materialOp] =
  transactionSchema.shape.operations.element.options;
const fixedInPlace = (doc: Project, { id }: { id: string }) =>
  transformLocked(doc.nodes, id)
    ? uiText("El nodo está bloqueado")
    : targetNode(doc, id).roomConfig
      ? uiText("Mueve las estancias desde las herramientas de arquitectura.")
      : undefined;
/** The node to move. A batch cannot move a set and one of its parts. */
function claim(next: Project, id: string, moved: Set<string>) {
  const holds = (set: string, part: string) =>
    set !== part && descendants(next.nodes, set).has(part);
  const other = [...moved].find((m) => holds(m, id) || holds(id, m));
  if (other)
    throw new CommandError(
      "conflict",
      [other, id],
      uiText("Mueve el conjunto o sus partes en transacciones separadas."),
    );
  moved.add(id);
  return targetNode(next, id);
}
export const editorCommands = createRegistry([
  defineCommand({
    id: "object.rename",
    version: 1,
    scope: "author",
    effect: "document",
    input: renameOp.omit({ type: true }),
    units: {},
    edit(next, { id, name }) {
      targetNode(next, id).name = name;
      return [id];
    },
  }),
  defineCommand({
    id: "material.set",
    version: 1,
    scope: "visitor",
    effect: "document",
    input: materialOp.omit({ type: true }),
    units: { value: "document" },
    edit(next, { id, slot, value, replace }, { scene }) {
      const node = targetNode(next, id);
      applyNodeMaterial(node, scene.get(id), slot, value, replace);
      return [id];
    },
  }),
  defineCommand({
    id: "object.transform",
    version: 1,
    scope: "visitor",
    effect: "document",
    input: transformInput,
    units: { position: "space", yaw: "deg" },
    unavailable: fixedInPlace,
    edit(next, { id, space, ...pose }, { moved }) {
      const node = claim(next, id, moved);
      const parent = worldMatrix(next.nodes, node.parentId);
      node.matrix =
        space === "world"
          ? worldPoseMatrix(node.matrix, parent, pose)
          : localPoseMatrix(node.matrix, pose);
      return [id];
    },
  }),
  defineCommand({
    id: "object.move",
    version: 1,
    scope: "visitor",
    effect: "document",
    input: moveOp.omit({ type: true }),
    units: { delta: "unit" },
    unavailable: fixedInPlace,
    edit(next, op, { moved }) {
      const node = claim(next, op.id, moved);
      const multiplier = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 }[
          op.unit
        ],
        delta = new Vector3(...op.delta).multiplyScalar(multiplier),
        parent = worldMatrix(next.nodes, node.parentId),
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
      return [node.id];
    },
  }),
]);
