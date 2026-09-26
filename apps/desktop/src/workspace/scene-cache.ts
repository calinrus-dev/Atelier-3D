import { AssetCache } from "../../../../packages/scene-core";
import { readAsset } from "../backend";

export const cache = new AssetCache(readAsset);
