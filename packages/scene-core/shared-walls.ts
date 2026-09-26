import type { Project } from "../document";
import { architectureModel } from "../document/architecture-model";
import type { SharedWall } from "../document/shared-boundaries";
export type { SharedWall } from "../document/shared-boundaries";
export { roomSharedSpans } from "../document/shared-boundaries";
/** Rendering and collision geometry consume the same persisted physical intervals. */
export function sharedWalls(doc: Project): SharedWall[] {
  return architectureModel(doc)
    .walls.filter((w) => w.faces.length === 2)
    .map((w) => ({
      id: w.id,
      rooms: w.faces.map((f) => f.roomId) as [string, string],
      edges: w.faces.map((f) => f.edgeId) as [string, string],
      from: [w.from[0], w.from[2]],
      to: [w.to[0], w.to[2]],
      floor: w.from[1],
      height: w.height,
      thickness: w.thickness,
      spans: w.faces.map((f) => ({
        start: f.start,
        end: f.end,
      })) as SharedWall["spans"],
    }));
}
