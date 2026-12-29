import type { Project, SceneNode } from "../document";
import { roomCells } from "../document/spatial";

type Nodes = Project["nodes"];

/**
 * Edits replace the node list instead of mutating it, so its identity stands
 * for its content: every view of one document shares a single computation.
 */
function perNodes<T>(compute: (nodes: Nodes) => T) {
  const known = new WeakMap<Nodes, { value: T }>();
  return (nodes: Nodes) => {
    let entry = known.get(nodes);
    if (!entry) known.set(nodes, (entry = { value: compute(nodes) }));
    return entry.value;
  };
}

/** Changes only when a behavior does: a moved piece keeps its playback. */
export const behaviorKey = perNodes((nodes) =>
  JSON.stringify(nodes.map((n) => [n.id, n.behavior])),
);
export const mirrorKey = perNodes((nodes) =>
  JSON.stringify(nodes.map((n) => [n.id, n.mirror, n.matrix])),
);
export const behaviorNodes = perNodes((nodes) =>
  nodes.filter((n) => n.behavior),
);

const cutawayRoles = ["ceiling", "north", "south", "east", "west"];
export interface CutawayWall {
  node: SceneNode;
  /** Extent of the owning room in its own frame. */
  room?: { minX: number; maxX: number; minZ: number; maxZ: number };
}
export const cutawayWalls = perNodes((nodes): CutawayWall[] => {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return nodes
    .filter((n) => n.surfaceRole && cutawayRoles.includes(n.surfaceRole))
    .map((node) => {
      const room = node.parentId && byId.get(node.parentId)?.roomConfig;
      if (!room) return { node };
      const cells = roomCells(room);
      return {
        node,
        room: {
          minX: Math.min(...cells.map((c) => c.x)),
          maxX: Math.max(...cells.map((c) => c.x + c.width)),
          minZ: Math.min(...cells.map((c) => c.z)),
          maxZ: Math.max(...cells.map((c) => c.z + c.depth)),
        },
      };
    });
});

/** Whether an open view hides this surface; `eye` is in the room's frame. */
export function cutawayHides(
  { node: { surfaceRole }, room }: CutawayWall,
  eye: { x: number; z: number },
  plan: boolean,
) {
  if (surfaceRole === "ceiling" || plan) return true;
  if (!room) return false;
  if (surfaceRole === "north") return eye.z < room.minZ;
  if (surfaceRole === "south") return eye.z > room.maxZ;
  if (surfaceRole === "east") return eye.x > room.maxX;
  return eye.x < room.minX;
}
