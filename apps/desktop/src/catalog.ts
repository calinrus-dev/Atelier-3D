import { t as uiText } from "../../../packages/i18n";
import type {
  AssetCredit,
  Project,
  SceneNode,
} from "../../../packages/document";
import {
  importNodes,
  loadGLB,
  disposeSource,
} from "../../../packages/scene-core";
import { readAsset, storeAsset } from "./backend";
export type SceneAssetStorage = {
  readAsset: typeof readAsset;
  storeAsset: typeof storeAsset;
};
export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  mount: "floor" | "surface" | "wall" | "ceiling";
  dimensions: [number, number, number];
  scaleBasis: "source" | "reference";
  style: string;
  file: string;
  thumbnail: string;
  credits: AssetCredit[];
  sha256?: string;
  bytes?: number;
}
/** Alternatives a person would accept in the same spot: same use, same mount,
 * closest in size first. A rug is no replacement for a sofa. */
export function similarItems(
  items: readonly CatalogItem[],
  current: CatalogItem,
  limit = 16,
) {
  const distance = (item: CatalogItem) =>
    item.dimensions.reduce(
      (sum, size, axis) =>
        sum +
        Math.abs(
          Math.log(
            Math.max(0.02, size) / Math.max(0.02, current.dimensions[axis]),
          ),
        ),
      0,
    );
  return items
    .filter(
      (i) =>
        i.id !== current.id &&
        i.category === current.category &&
        i.mount === current.mount,
    )
    .map((item) => ({ item, score: distance(item) }))
    .filter(({ score }) => score < 2)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ item }) => item);
}
let catalogPromise: Promise<CatalogItem[]> | undefined;
export function catalog() {
  return (catalogPromise ??= fetch("./catalog/manifest.json")
    .then(async (r) => {
      if (!r.ok) throw Error(uiText("No se pudo cargar el catálogo incluido"));
      return (await r.json()).items as CatalogItem[];
    })
    .catch((e) => {
      catalogPromise = undefined;
      throw e;
    }));
}
export async function catalogNodes(
  item: CatalogItem,
  storage: SceneAssetStorage = { storeAsset, readAsset },
): Promise<{
  nodes: SceneNode[];
  resources: Project["resources"];
  rootId: string;
}> {
  const r = await fetch("./catalog/" + item.file);
  if (!r.ok) throw Error(uiText("No se encuentra el modelo incluido"));
  const bytes = await r.arrayBuffer(),
    hash = await storage.storeAsset(bytes);
  if (item.sha256 && item.sha256 !== hash)
    throw Error(uiText("El modelo incluido no coincide con su hash"));
  const loaded = await loadGLB(await storage.readAsset(hash));
  loaded.root.name = item.name;
  const nodes = importNodes(loaded.root, hash);
  disposeSource(loaded.root);
  nodes[0].catalogId = item.id;
  nodes[0].support = item.mount;
  nodes[0].name = item.name;
  return {
    nodes,
    rootId: nodes[0].id,
    resources: {
      [hash]: {
        name: item.name + ".glb",
        bytes: bytes.byteLength,
        credits: item.credits,
      },
    },
  };
}
