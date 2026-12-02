import { z } from "zod";
import type { Project } from "./index";
import { visualMaterialEdits } from "./material-commands";

export const bakeSchema = z.object({
  version: z.literal(1),
  asset: z.string().regex(/^[a-f0-9]{64}$/),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  created: z.string().max(80),
  resolution: z.number().int().min(128).max(2048),
  samples: z.number().int().min(1).max(512),
  bounces: z.number().int().min(1).max(4),
  meshCount: z.number().int().min(1).max(10000),
  seconds: z.number().finite().min(0),
});

// Only data that changes light transport; labels, cameras and the UI do not invalidate a bake.
export function bakeInput(doc: Project) {
  return JSON.stringify({
    nodes: doc.nodes
      .filter((n) => !n.referenceImage)
      .map((n) => ({
        id: n.id,
        parentId: n.parentId,
        asset: n.asset,
        path: n.path,
        matrix: n.matrix,
        visible: n.visible,
        published: n.published,
        materials: visualMaterialEdits(n.materials),
        roomConfig: n.roomConfig,
        wallConfig: n.wallConfig,
        stairs: n.stairs,
        surfaceRole: n.surfaceRole,
        geometryBaked: n.geometryBaked,
        behavior: n.behavior,
      })),
    lights: doc.lights ?? [],
    environment: doc.lighting?.environment ?? null,
    options: doc.options,
    selections: doc.selections,
  });
}
export async function bakeRevision(doc: Project) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(bakeInput(doc)),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
