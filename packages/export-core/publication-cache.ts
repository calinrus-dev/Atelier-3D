import { t as uiText } from "../i18n";
import { AssetCache, sha256 } from "../scene-core";

/** A publication is a closed resource set: missing assets must never become the main scene. */
export async function createPublicationCache(publication: {
  bytes: ArrayBuffer;
  additionalAssets: Record<string, ArrayBuffer>;
}) {
  const mainHash = await sha256(publication.bytes);
  const assets = new Map(Object.entries(publication.additionalAssets));
  assets.set(mainHash, publication.bytes);
  return new AssetCache(async (hash) => {
    const bytes = assets.get(hash);
    if (!bytes)
      throw Error(uiText("Falta un recurso de la publicación: {0}", [hash]));
    return bytes;
  });
}
