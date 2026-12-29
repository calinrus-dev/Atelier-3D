import {
  Box3,
  BufferGeometry,
  DoubleSide,
  Line3,
  Matrix4,
  Matrix3,
  Mesh,
  Ray,
  Vector3,
  type Object3D,
} from "three";
import { MeshBVH, acceleratedRaycast, ExtendedTriangle } from "three-mesh-bvh";
/** Weak ownership follows geometry lifetime. Indirect mode preserves source indices. */
const trees = new WeakMap<BufferGeometry, MeshBVH>();
export function spatialIndex(geometry: BufferGeometry) {
  let tree = trees.get(geometry);
  if (!tree && geometry.getAttribute("position")?.count >= 3) {
    tree = new MeshBVH(geometry, { indirect: true, targetLeafSize: 10 });
    trees.set(geometry, tree);
    geometry.boundsTree = tree;
    geometry.addEventListener("dispose", () => {
      trees.delete(geometry);
      geometry.boundsTree = undefined;
    });
  }
  return tree;
}
export function accelerateScene(root: Object3D) {
  root.traverse((o) => {
    if (o instanceof Mesh && !Reflect.get(o, "isSkinnedMesh")) {
      spatialIndex(o.geometry);
      o.raycast = acceleratedRaycast;
    }
  });
}
function insideMesh(geometry: BufferGeometry, point: Vector3) {
  const tree = spatialIndex(geometry);
  if (!tree || !geometry.boundingBox?.containsPoint(point)) return false;
  const direction = new Vector3(0.743, 0.391, 0.543).normalize();
  const hits = tree
    .raycast(new Ray(point, direction), DoubleSide)
    .filter((h) => h.distance > 1e-6)
    .sort((a, b) => a.distance - b.distance);
  // Merged wall blocks share internal faces. Entry + exit at the same
  // distance cancel; deduplicating them into one crossing invents a solid
  // across a perfectly open doorway. Coplanar triangles with the same normal
  // still count once (a ray can hit the diagonal of a quad).
  let winding = 0;
  for (let i = 0; i < hits.length;) {
    const distance = hits[i].distance;
    let enters = false,
      exits = false;
    while (i < hits.length && hits[i].distance - distance < 1e-5) {
      const dot = hits[i].face!.normal.dot(direction);
      enters ||= dot < -1e-7;
      exits ||= dot > 1e-7;
      i++;
    }
    winding += Number(exits) - Number(enters);
  }
  return winding !== 0;
}
export function meshesOverlap(
  a: BufferGeometry,
  am: Matrix4,
  b: BufferGeometry,
  bm: Matrix4,
  containment = true,
) {
  const at = spatialIndex(a),
    bt = spatialIndex(b);
  if (!at || !bt) return false;
  const relative = am.clone().invert().multiply(bm);
  if (at.intersectsGeometry(b, relative)) return true;
  if (!containment) return false;
  // Surface intersections alone miss one closed solid entirely within another.
  const ap = a.getAttribute("position"),
    bp = b.getAttribute("position");
  return (
    insideMesh(
      a,
      new Vector3().fromBufferAttribute(bp, 0).applyMatrix4(relative),
    ) ||
    insideMesh(
      b,
      new Vector3().fromBufferAttribute(ap, 0).applyMatrix4(relative.invert()),
    )
  );
}
export function physicalVisible(o: Object3D) {
  for (let current: Object3D | null = o; current; current = current.parent)
    if (
      !(current.userData.atelierPhysicalVisible ?? current.visible) ||
      current.userData.referenceImage ||
      current.userData.atelierRuntime
    )
      return false;
  return true;
}
export function inheritedPhysics(
  o: Object3D,
  key: "collisionMode" | "walkable",
): unknown {
  for (let current: Object3D | null = o; current; current = current.parent)
    if (current.userData[key] !== undefined) return current.userData[key];
}
export function visibleSolid(o: Object3D) {
  if (inheritedPhysics(o, "collisionMode") === "none") return false;
  if (!physicalVisible(o)) return false;
  let current: Object3D | null = o;
  while (current) {
    if (current.userData.surfaceRole === "stairs") return false;
    current = current.parent;
  }
  return o instanceof Mesh;
}
const HIDDEN = 1,
  STAIRS = 2,
  INTANGIBLE = 4,
  SURFACE = 8,
  WALKABLE = 16;
/** Flags of an object from its own data and its parent's flags. Agrees with
 * physicalVisible, inheritedPhysics and visibleSolid without climbing the
 * hierarchy once per mesh. */
function physicsFlags(o: Object3D, inherited: number) {
  const { collisionMode, walkable, surfaceRole } = o.userData;
  let flags = inherited;
  if (
    !(o.userData.atelierPhysicalVisible ?? o.visible) ||
    o.userData.referenceImage ||
    o.userData.atelierRuntime
  )
    flags |= HIDDEN;
  if (surfaceRole === "stairs") flags |= STAIRS;
  if (collisionMode !== undefined) {
    flags &= ~(INTANGIBLE | SURFACE);
    if (collisionMode === "none") flags |= INTANGIBLE;
    if (collisionMode === "surface") flags |= SURFACE;
  }
  if (walkable !== undefined)
    flags = walkable === true ? flags | WALKABLE : flags & ~WALKABLE;
  return flags;
}
function ancestorFlags(o: Object3D | null): number {
  return o ? physicsFlags(o, ancestorFlags(o.parent)) : 0;
}

interface Collider {
  mesh: Mesh;
  tree: MeshBVH;
  matrix: Matrix4;
  bounds: Box3;
  solid: boolean;
  shell: boolean;
  floor: boolean;
  order: number;
  query: number;
  moved: boolean;
}
const CELL = 2,
  MAX_CELLS = 64,
  MAX_MOVED = 64;
const cellKey = (x: number, z: number) => (x * 73856093) ^ (z * 19349663);

/** World bounds of the walk colliders under a root, on a horizontal grid. */
class WalkColliders {
  hasFloor = false;
  private colliders: Collider[] = [];
  private cells = new Map<number, Collider[]>();
  private wide: Collider[] = [];
  private moved = 0;
  private count = 0;
  private changed = false;
  private query = 0;

  /** Compares every mesh with the last visit, so an edit, a moving door or a
   * replaced geometry can never leave a stale entry. World matrices are
   * refreshed in the same pass, which spares a second traversal. */
  sync(root: Object3D) {
    this.hasFloor = this.changed = false;
    this.count = 0;
    this.visit(root, ancestorFlags(root.parent));
    if (this.count !== this.colliders.length) {
      this.colliders.length = this.count;
      this.changed = true;
    }
    if (this.changed) this.rebuild();
  }

  private visit(o: Object3D, inherited: number) {
    // Forced: authored matrices are written without raising the dirty flag.
    o.updateWorldMatrix(false, false, true);
    const flags = physicsFlags(o, inherited);
    if (flags & HIDDEN) {
      for (const child of o.children) child.updateMatrixWorld(true);
      return;
    }
    if (o instanceof Mesh) {
      const role = o.userData.surfaceRole,
        solid = !(flags & (INTANGIBLE | STAIRS)),
        floor =
          role === "floor" || role === "stairs" || (flags & WALKABLE) !== 0;
      this.hasFloor ||= floor;
      if (solid || floor) this.track(o, solid, (flags & SURFACE) !== 0, floor);
    }
    for (const child of o.children) this.visit(child, flags);
  }

  private track(mesh: Mesh, solid: boolean, shell: boolean, floor: boolean) {
    const known = this.colliders[this.count];
    // Disposing a geometry clears boundsTree, so its entry is measured again.
    if (known?.mesh === mesh && known.tree === mesh.geometry.boundsTree) {
      known.solid = solid;
      known.shell = shell;
      known.floor = floor;
      this.count++;
      if (!known.matrix.equals(mesh.matrixWorld)) this.move(known);
      return;
    }
    const tree = spatialIndex(mesh.geometry);
    if (!tree) return;
    const order = this.count++;
    this.changed = true;
    this.colliders[order] = {
      mesh,
      tree,
      matrix: mesh.matrixWorld.clone(),
      bounds: tree.getBoundingBox(new Box3()).applyMatrix4(mesh.matrixWorld),
      solid,
      shell,
      floor,
      order,
      query: 0,
      moved: false,
    };
  }

  /** A door in motion joins the colliders tested everywhere, since its old
   * cells no longer bound it. Regridding the scene waits for many of them. */
  private move(collider: Collider) {
    const { mesh, tree, matrix, bounds } = collider;
    matrix.copy(mesh.matrixWorld);
    tree.getBoundingBox(bounds).applyMatrix4(matrix);
    if (collider.moved) return;
    collider.moved = true;
    this.wide.push(collider);
    if (++this.moved > MAX_MOVED) this.changed = true;
  }

  private rebuild() {
    this.cells.clear();
    this.wide = [];
    this.moved = 0;
    for (const collider of this.colliders) {
      collider.moved = false;
      const { min, max } = collider.bounds,
        x0 = Math.floor(min.x / CELL),
        x1 = Math.floor(max.x / CELL),
        z0 = Math.floor(min.z / CELL),
        z1 = Math.floor(max.z / CELL);
      // Slabs and terrain are always candidates; so are non-finite bounds.
      if (!((x1 - x0 + 1) * (z1 - z0 + 1) <= MAX_CELLS)) {
        this.wide.push(collider);
        continue;
      }
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const key = cellKey(x, z),
            cell = this.cells.get(key);
          if (cell) cell.push(collider);
          else this.cells.set(key, [collider]);
        }
    }
  }

  /** Colliders whose bounds touch the box, in scene order. */
  private near(box: Box3, role: "solid" | "floor") {
    const found: Collider[] = [],
      query = ++this.query;
    const collect = (list: Collider[] | undefined) => {
      for (const collider of list ?? [])
        if (
          collider.query !== query &&
          collider[role] &&
          collider.bounds.intersectsBox(box)
        ) {
          collider.query = query;
          found.push(collider);
        }
    };
    collect(this.wide);
    for (
      let x = Math.floor(box.min.x / CELL);
      x <= Math.floor(box.max.x / CELL);
      x++
    )
      for (
        let z = Math.floor(box.min.z / CELL);
        z <= Math.floor(box.max.z / CELL);
        z++
      )
        collect(this.cells.get(cellKey(x, z)));
    return found.sort((a, b) => a.order - b.order);
  }

  /** Floors and stairs above or below a point, at any height. */
  floorsAt(point: Vector3) {
    const margin = 1e-3;
    return this.near(
      new Box3(
        new Vector3(point.x - margin, -Infinity, point.z - margin),
        new Vector3(point.x + margin, Infinity, point.z + margin),
      ),
      "floor",
    ).map((collider) => collider.mesh);
  }

  capsuleClear(eye: Vector3, floor: number, eyeHeight: number, radius = 0.18) {
    const segment = new Line3(
      new Vector3(eye.x, floor + radius + 0.02, eye.z),
      new Vector3(
        eye.x,
        Math.max(floor + radius + 0.02, floor + eyeHeight - 0.08),
        eye.z,
      ),
    );
    const worldBounds = new Box3()
      .setFromPoints([segment.start, segment.end])
      .expandByScalar(radius);
    return !this.near(worldBounds, "solid").some((collider) =>
      capsuleHits(collider, segment, worldBounds, radius),
    );
  }
}

/** World-space capsule vs actual triangles also works under nonuniform parents. */
function capsuleHits(
  { mesh, tree, shell }: Collider,
  segment: Line3,
  worldBounds: Box3,
  radius: number,
) {
  const inverse = mesh.matrixWorld.clone().invert(),
    localBounds = worldBounds.clone().applyMatrix4(inverse),
    tri = new ExtendedTriangle();
  // A capsule fully enclosed in a closed solid has no triangle crossing.
  if (
    !shell &&
    insideMesh(
      mesh.geometry,
      segment.start.clone().lerp(segment.end, 0.5).applyMatrix4(inverse),
    )
  )
    return true;
  return tree.shapecast({
    intersectsBounds: (b) => b.intersectsBox(localBounds),
    intersectsTriangle: (t) => {
      tri.a.copy(t.a).applyMatrix4(mesh.matrixWorld);
      tri.b.copy(t.b).applyMatrix4(mesh.matrixWorld);
      tri.c.copy(t.c).applyMatrix4(mesh.matrixWorld);
      tri.needsUpdate = true;
      return (
        tri.closestPointToSegment(segment, new Vector3(), new Vector3()) <
        radius - 0.003
      );
    },
  });
}

const walkIndexes = new WeakMap<Object3D, WalkColliders>();
/** Index of the scene as it is now. Call it again after anything may change. */
export function walkColliders(root: Object3D) {
  let index = walkIndexes.get(root);
  if (!index) walkIndexes.set(root, (index = new WalkColliders()));
  index.sync(root);
  return index;
}
export function capsuleClear(
  root: Object3D,
  eye: Vector3,
  floor: number,
  eyeHeight: number,
  radius?: number,
) {
  return walkColliders(root).capsuleClear(eye, floor, eyeHeight, radius);
}

/** Two-sided floor query independent of a render material's culling policy. */
export function supportBelow(
  floors: readonly Mesh[],
  origin: Vector3,
  distance: number,
): Vector3 | null {
  const worldRay = new Ray(origin, new Vector3(0, -1, 0));
  let nearest = distance + 1e-6,
    result: Vector3 | null = null;
  for (const mesh of floors) {
    if (!physicalVisible(mesh)) continue;
    const tree = spatialIndex(mesh.geometry);
    if (!tree) continue;
    const localRay = worldRay
        .clone()
        .applyMatrix4(mesh.matrixWorld.clone().invert()),
      normalMatrix = new Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (const hit of tree.raycast(localRay, DoubleSide)) {
      if (!hit.face) continue;
      const normalY = hit.face.normal.clone().applyNormalMatrix(normalMatrix).y;
      if (
        (inheritedPhysics(mesh, "collisionMode") === "surface"
          ? Math.abs(normalY)
          : normalY) <= 0.5
      )
        continue;
      const point = hit.point.clone().applyMatrix4(mesh.matrixWorld),
        d = origin.y - point.y;
      if (d >= -1e-5 && d <= distance && d < nearest) {
        nearest = d;
        result = point;
      }
    }
  }
  return result;
}
