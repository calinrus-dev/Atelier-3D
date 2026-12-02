import { t as uiText } from "../i18n";
import {
  Mesh,
  MeshStandardMaterial,
  TextureLoader,
  RepeatWrapping,
  SRGBColorSpace,
  NoColorSpace,
  type Texture,
} from "three";
import type { MaterialEdit } from "../document";
import type { Resolver } from "./index";
import { unpackMedia } from "./media-resource";
export const textureChannels = {
  color: "map",
  normal: "normalMap",
  roughness: "roughnessMap",
  metalness: "metalnessMap",
  ao: "aoMap",
  emissive: "emissiveMap",
} as const;
export type TextureChannel = keyof typeof textureChannels;
export async function applyTextureMaps(
  mesh: Mesh,
  slot: number,
  edit: MaterialEdit,
  resolve: Resolver,
  owned: Texture[],
) {
  const material = Array.isArray(mesh.material)
    ? mesh.material[slot]
    : mesh.material;
  if (!(material instanceof MeshStandardMaterial)) return;
  const entries = Object.entries(edit.maps ?? {}) as [TextureChannel, string][];
  if (entries.length && !mesh.geometry.getAttribute("uv"))
    throw Error(
      uiText(
        "La superficie «{0}» no tiene coordenadas UV. Añádelas en el modelo antes de aplicar texturas.",
        [mesh.name],
      ),
    );
  for (const [channel, hash] of entries) {
    const bytes = unpackMedia(await resolve(hash), "image/png"),
      url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    try {
      const texture = await new TextureLoader().loadAsync(url);
      texture.flipY = false;
      texture.colorSpace =
        channel === "color" || channel === "emissive"
          ? SRGBColorSpace
          : NoColorSpace;
      texture.name = `Atelier ${channel}`;
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      owned.push(texture);
      material[textureChannels[channel]] = texture;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (
    (!edit.surface || edit.surface === "original") &&
    (edit.tileSize !== undefined || edit.rotation !== undefined)
  ) {
    for (const key of Object.values(textureChannels)) {
      const original = material[key];
      if (!original) continue;
      const texture = original.clone();
      if (edit.tileSize !== undefined) {
        texture.wrapS = texture.wrapT = RepeatWrapping;
        texture.repeat.setScalar(1 / edit.tileSize);
      }
      if (edit.rotation !== undefined)
        texture.rotation = (edit.rotation * Math.PI) / 180;
      owned.push(texture);
      material[key] = texture;
    }
  }
  material.needsUpdate = true;
}
