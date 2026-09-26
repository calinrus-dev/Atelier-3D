import { useState, useEffect } from "react";
import { type CatalogItem } from "../catalog";
import { type SceneNode, type Project } from "../../../../packages/document";
import { type BuiltScene } from "../../../../packages/viewer-runtime/Viewport";
import type { Support } from "../../../../packages/viewer-runtime/Placement";

export function usePlacementDraft() {
  const [pending, setPending] = useState<{
    item: Pick<CatalogItem, "name">;
    nodes: SceneNode[];
    resources: Project["resources"];
    rootId: string;
    built: BuiltScene;
    support: Support;
    angle: number;
  } | null>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const placementLimits = true;
  useEffect(
    () => () => {
      pending?.built.dispose();
    },
    [pending?.built],
  );
  return { pending, setPending, replaceId, setReplaceId, placementLimits };
}
export type PlacementDraft = ReturnType<typeof usePlacementDraft>;
