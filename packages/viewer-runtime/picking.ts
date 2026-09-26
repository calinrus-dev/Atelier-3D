import { Box3, Vector3, type Intersection, type Object3D } from "three";
import { insideRoom } from "../document/spatial";
import type { Project } from "../document";
import { sectionContains } from "./precision";
import {
  architectureIds,
  containingRoom,
  roomRoots,
} from "../document/organization";
/** Three.js raycasts invisible meshes too. Skip hidden ancestors and exterior shells. */
export function pickSceneNode(
  hits: (Pick<Intersection, "object"> & Partial<Pick<Intersection, "point">>)[],
  camera: Vector3,
  doc: Project,
  map: Map<string, Object3D>,
) {
  const architecture = architectureIds(doc.nodes);
  for (const hit of hits) {
    if (hit.point && !sectionContains(hit.point, doc.lighting?.section))
      continue;
    let o: Object3D | null = hit.object,
      visible = true,
      id: string | undefined;
    while (o) {
      if (!o.visible) visible = false;
      id ??= o.userData.atelierId;
      o = o.parent;
    }
    if (!visible || !id) continue;
    if (architecture.has(id)) {
      const room = containingRoom(doc.nodes, id) ?? roomRoots(doc.nodes)[0],
        object = room && map.get(room.id);
      if (!object) continue;
      const p = object.worldToLocal(camera.clone()),
        r = room.roomConfig;
      const inside = r
        ? insideRoom(r, p.x, p.z) && p.y > 0 && p.y < r.height
        : new Box3().setFromObject(object).containsPoint(camera);
      if (!inside) continue;
    }
    return id;
  }
  return null;
}
