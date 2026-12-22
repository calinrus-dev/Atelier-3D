import { Euler, Matrix3, Quaternion, Vector3, type Object3D } from "three";
import type { Project } from "../document";
import { containingRoom, roomRoots } from "../document/organization";
import { capsuleClear } from "../scene-core/spatial-index";
import { floorMeshes, supported, walkStart } from "./walking";
import type { SavedView } from "./PlanNavigator";

const UP = new Vector3(0, 1, 0);
export const yawOf = (q: { x: number; y: number; z: number; w: number }) =>
  new Euler().setFromQuaternion(new Quaternion(q.x, q.y, q.z, q.w), "YXZ").y;

/** Play-space origin that leaves the headset itself at a pose. The wearer may
 * stand anywhere in the room and face anywhere: both are compensated. */
export function originForHead(
  head: {
    position: { x: number; y: number; z: number };
    orientation: { x: number; y: number; z: number; w: number };
  },
  stand: Vector3,
  yaw: number,
) {
  const turn = yaw - yawOf(head.orientation);
  return {
    yaw: turn,
    origin: stand
      .clone()
      .sub(
        new Vector3(head.position.x, 0, head.position.z).applyAxisAngle(
          UP,
          turn,
        ),
      ),
  };
}

/** Where a person should stand to see a saved camera. Orbit cameras float, sit
 * too low or lie outside the room; a wearer needs a floor and head room. */
export function standForView(
  root: Object3D,
  map: Map<string, Object3D>,
  doc: Project,
  view: Pick<SavedView, "camera" | "roomId">,
  height: number,
): { stand: Vector3; yaw: number } {
  const eye = new Vector3(...view.camera.position),
    target = new Vector3(...view.camera.target);
  const roomId = view.roomId && containingRoom(doc.nodes, view.roomId)?.id;
  const room =
    (roomId && map.get(roomId)) ||
    map.get(roomRoots(doc.nodes)[0]?.id ?? "") ||
    root;
  const floors = floorMeshes(room);
  let ground = 0,
    best = Infinity;
  for (const floor of floors) {
    floor.geometry.computeBoundingBox();
    const top = floor.geometry
      .boundingBox!.clone()
      .applyMatrix4(floor.matrixWorld).max.y;
    // The storey the camera belongs to is the nearest floor below it.
    const gap = eye.y - top;
    if (gap > -0.2 && gap < best) {
      best = gap;
      ground = top;
    }
  }
  const preferred = new Vector3(eye.x, ground + height, eye.z);
  let stand = preferred;
  if (
    !supported(floors, preferred, ground) ||
    !capsuleClear(root, preferred, ground, height)
  )
    try {
      stand = walkStart(root, room, preferred, ground, height);
    } catch {
      // A scene without walkable floor still deserves its viewpoint.
    }
  const facing = target.clone().sub(stand);
  if (Math.hypot(facing.x, facing.z) < 0.05) facing.copy(target).sub(eye);
  return {
    stand: new Vector3(stand.x, stand.y - height, stand.z),
    yaw: Math.atan2(-facing.x, -facing.z),
  };
}

/** Snap a free heading to the room's axes so repeated nudges stay parallel. */
export function headingAxes(forward: Vector3, basis?: Object3D) {
  const x = new Vector3(1, 0, 0),
    z = new Vector3(0, 0, 1);
  if (basis) {
    const linear = new Matrix3().setFromMatrix4(basis.matrixWorld);
    x.applyMatrix3(linear).setY(0).normalize();
    z.applyMatrix3(linear).setY(0).normalize();
  }
  const ahead = [x, x.clone().negate(), z, z.clone().negate()].reduce((a, b) =>
    b.dot(forward) > a.dot(forward) ? b : a,
  );
  return { ahead, right: new Vector3(-ahead.z, 0, ahead.x) };
}
