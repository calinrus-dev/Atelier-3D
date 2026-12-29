import {
  Box3,
  BoxGeometry,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Matrix4,
  Mesh,
  Plane,
  Vector3,
  type Object3D,
  type Ray,
} from "three";
import type { Project } from "../document";
import { createPlacementValidator } from "../scene-core/constraints";
import { headingDegrees, worldMatrix } from "../scene-core/automation";

const UP = new Vector3(0, 1, 0);
/** Bounds in the object's own axes, so the outline turns with the piece. */
export function ownBounds(object: Object3D) {
  object.updateWorldMatrix(true, true);
  const inverse = object.matrixWorld.clone().invert(),
    bounds = new Box3();
  object.traverse((o) => {
    if (!(o instanceof Mesh) || o.userData.atelierRuntime || !o.visible) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    bounds.union(
      o.geometry
        .boundingBox!.clone()
        .applyMatrix4(inverse.clone().multiply(o.matrixWorld)),
    );
  });
  return bounds;
}

/** Wire box around the piece under the pointer, selected or being carried. */
export class PieceOutline {
  readonly lines = new LineSegments(
    new EdgesGeometry(new BoxGeometry(1, 1, 1)),
    new LineBasicMaterial({
      color: "#a5c9ff",
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      toneMapped: false,
    }),
  );
  private object: Object3D | null = null;
  private fit = new Matrix4();
  constructor() {
    this.lines.matrixAutoUpdate = false;
    this.lines.visible = false;
    this.lines.renderOrder = 90;
    this.lines.userData.atelierRuntime = true;
    this.lines.raycast = () => {};
  }
  show(object: Object3D | null, color = "#a5c9ff") {
    if (object !== this.object) {
      this.object = object;
      if (object) {
        const bounds = ownBounds(object);
        if (bounds.isEmpty()) this.object = null;
        else
          this.fit.compose(
            bounds.getCenter(new Vector3()),
            this.lines.quaternion.identity(),
            bounds.getSize(new Vector3()).addScalar(0.02),
          );
      }
    }
    this.lines.visible = !!this.object;
    if (!this.object) return;
    this.lines.material.color.set(color);
    this.lines.matrix.multiplyMatrices(this.object.matrixWorld, this.fit);
    this.lines.matrixWorldNeedsUpdate = true;
  }
  dispose() {
    this.lines.removeFromParent();
    this.lines.geometry.dispose();
    this.lines.material.dispose();
  }
}

/** One piece held at the end of a pointer. The document is untouched until it
 * is dropped; the preview only ever shows poses the drop would accept.
 * It moves in world metres and turns about world up, whatever its parent is;
 * only `start` and `accepted` are local matrices. */
export class Carry {
  readonly object: Object3D;
  blocked = false;
  private start: Matrix4;
  private shape: Matrix4;
  private toParent: Matrix4;
  private plane: Plane;
  /** Last pointer position on the plane; unset until the pointer meets it. */
  private grab: Vector3 | null;
  private center: Vector3;
  private wanted: Vector3;
  private reach: Vector3;
  private turn = 0;
  private wantedTurn = 0;
  /** Directions to slide along: the axes of the parent, usually the walls. */
  private axes: Vector3[];
  /** Parent pose in the document, which is where the drop is applied. */
  private authored: Matrix4;
  private validate: ReturnType<typeof createPlacementValidator>;
  private accepted: Matrix4;

  constructor(
    doc: Project,
    map: Map<string, Object3D>,
    readonly id: string,
    grabbed: Vector3 | null,
  ) {
    const node = doc.nodes.find((n) => n.id === id)!,
      object = map.get(id)!;
    this.object = object;
    object.updateWorldMatrix(true, true);
    this.start = new Matrix4().fromArray(node.matrix);
    this.accepted = this.start.clone();
    const parent = object.parent?.matrixWorld.clone() ?? new Matrix4();
    this.toParent = parent.clone().invert();
    this.authored = worldMatrix(doc.nodes, node.parentId);
    this.axes = [0, 2, 1].map((i) =>
      new Vector3().setFromMatrixColumn(parent, i).normalize(),
    );
    const world = parent.clone().multiply(this.start),
      origin = new Vector3().setFromMatrixPosition(world);
    this.shape = world.clone().setPosition(0, 0, 0);
    const bounds = ownBounds(object);
    this.center = (
      bounds.isEmpty() ? new Vector3() : bounds.getCenter(new Vector3())
    ).applyMatrix4(world);
    this.wanted = this.center.clone();
    this.reach = this.center.clone().sub(origin);
    this.grab = grabbed?.clone() ?? null;
    const normal =
      node.support === "wall"
        ? new Vector3(0, 0, 1).transformDirection(object.matrixWorld)
        : UP.clone();
    this.plane = new Plane().setFromNormalAndCoplanarPoint(
      normal,
      this.grab ?? this.center,
    );
    this.validate = createPlacementValidator(doc, map);
  }
  rotate(degrees: number) {
    this.wantedTurn += degrees;
  }
  private pose(center: Vector3, turn: number) {
    const spin = new Matrix4().makeRotationY(MathUtils.degToRad(turn));
    return new Matrix4()
      .makeTranslation(
        center.clone().sub(this.reach.clone().applyMatrix4(spin)),
      )
      .multiply(spin)
      .multiply(this.shape)
      .premultiply(this.toParent);
  }
  private accept(center: Vector3, turn: number) {
    const matrix = this.pose(center, turn);
    try {
      this.validate({ [this.id]: matrix.toArray() });
    } catch {
      return false;
    }
    this.accepted = matrix;
    this.center.copy(center);
    this.turn = turn;
    return true;
  }
  /** Returns true on the frame the piece first runs into something. */
  update(ray: Ray, seconds: number) {
    const hit = ray.intersectPlane(this.plane, new Vector3());
    if (hit && hit.distanceTo(ray.origin) < 9) {
      if (this.grab) this.wanted.add(hit.clone().sub(this.grab));
      this.grab = hit;
    }
    const before = this.blocked;
    this.blocked = false;
    if (
      this.wantedTurn !== this.turn &&
      !this.accept(this.center, this.wantedTurn)
    )
      this.blocked = true;
    const step = this.wanted
      .clone()
      .sub(this.center)
      .multiplyScalar(1 - Math.exp(-20 * Math.min(seconds, 0.1)));
    if (step.lengthSq() > 1e-8) {
      const at = this.center.clone();
      let moved = false;
      for (const share of [1, 0.4])
        if (
          (moved = this.accept(
            at.clone().addScaledVector(step, share),
            this.turn,
          ))
        )
          break;
      if (!moved) {
        this.blocked = true;
        // Slide along whatever is in the way.
        for (const axis of this.axes) {
          const along = step.dot(axis);
          if (Math.abs(along) < 1e-5) continue;
          this.accept(
            this.center.clone().addScaledVector(axis, along),
            this.turn,
          );
        }
      }
    }
    this.show(this.accepted);
    return this.blocked && !before;
  }
  private show(matrix: Matrix4) {
    this.object.matrix.copy(matrix);
    this.object.matrixAutoUpdate = false;
    this.object.updateMatrixWorld(true);
  }
  cancel() {
    this.show(this.start);
  }
  /** The accepted world pose, or null when the piece never left its place. */
  result() {
    const world = this.authored.clone().multiply(this.accepted),
      position = new Vector3().setFromMatrixPosition(world),
      from = this.authored.clone().multiply(this.start);
    if (
      this.turn === 0 &&
      position.distanceTo(new Vector3().setFromMatrixPosition(from)) < 0.004
    )
      return null;
    return {
      space: "world" as const,
      position: position.toArray(),
      yaw: headingDegrees(world),
    };
  }
}
