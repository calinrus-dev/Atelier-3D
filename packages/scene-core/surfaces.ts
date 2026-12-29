import { t as uiText } from "../i18n";
import {
  DataTexture,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  LinearFilter,
  LinearMipmapLinearFilter,
  type MeshStandardMaterial,
  CanvasTexture,
  type Texture,
} from "three";
import type { MaterialEdit } from "../document";
import {
  patternSpans,
  surfacePixels,
  type ArchitecturalSurface,
} from "./surface-maps";
export type Surface = NonNullable<MaterialEdit["surface"]>;
export const surfacePresets: {
  id: Surface;
  name: string;
  color: string;
  roughness: number;
  tileSize: number;
  use: string;
}[] = [
  {
    id: "oak",
    name: uiText("Roble en lamas"),
    color: "#c4a070",
    roughness: 0.62,
    tileSize: 1.2,
    use: "Suelo",
  },
  {
    id: "parquet",
    name: uiText("Parquet en damero"),
    color: "#b98e5f",
    roughness: 0.6,
    tileSize: 0.8,
    use: "Suelo",
  },
  {
    id: "terrazzo",
    name: uiText("Terrazo"),
    color: "#e1d8c9",
    roughness: 0.52,
    tileSize: 1,
    use: "Suelo",
  },
  {
    id: "tiles",
    name: uiText("Baldosa cerámica"),
    color: "#d8d4c9",
    roughness: 0.34,
    tileSize: 0.6,
    use: "Suelo y pared",
  },
  {
    id: "marble",
    name: uiText("Mármol"),
    color: "#eee9df",
    roughness: 0.26,
    tileSize: 1.2,
    use: "Suelo y pared",
  },
  {
    id: "concrete",
    name: uiText("Microcemento"),
    color: "#ada79c",
    roughness: 0.84,
    tileSize: 1,
    use: "Suelo y pared",
  },
  {
    id: "carpet",
    name: uiText("Moqueta"),
    color: "#8c9285",
    roughness: 1,
    tileSize: 0.5,
    use: "Suelo",
  },
  {
    id: "stone",
    name: uiText("Piedra natural"),
    color: "#b8af9d",
    roughness: 0.86,
    tileSize: 0.8,
    use: "Suelo y pared",
  },
  {
    id: "paint",
    name: uiText("Pintura mate"),
    color: "#e5e2db",
    roughness: 0.88,
    tileSize: 1,
    use: "Pared y techo",
  },
  {
    id: "plaster",
    name: uiText("Estuco"),
    color: "#d9cbbb",
    roughness: 0.94,
    tileSize: 1,
    use: "Pared y techo",
  },
  {
    id: "brick",
    name: uiText("Ladrillo visto"),
    color: "#b77d61",
    roughness: 0.9,
    tileSize: 0.6,
    use: "Pared",
  },
  {
    id: "linen",
    name: uiText("Lino"),
    color: "#cec3ae",
    roughness: 0.92,
    tileSize: 0.4,
    use: "Tejido",
  },
  {
    id: "velvet",
    name: uiText("Terciopelo"),
    color: "#355e4b",
    roughness: 0.82,
    tileSize: 0.5,
    use: "Tejido",
  },
  {
    id: "leather",
    name: uiText("Cuero"),
    color: "#8c4e2a",
    roughness: 0.46,
    tileSize: 0.15,
    use: "Tejido",
  },
  {
    id: "smooth",
    name: uiText("Liso"),
    color: "#e8e6e1",
    roughness: 0.4,
    tileSize: 1,
    use: "Laca y metal",
  },
];
type SurfaceMaps = { map: Texture; normal: Texture; roughness?: Texture };
const textures = new Map<Surface, SurfaceMaps>();
const tileTextures = new Map<number, SurfaceMaps>();
function pixelTexture(pixels: Uint8Array, size: number): Texture {
  if (typeof document === "undefined")
    return new DataTexture(pixels, size, size, RGBAFormat);
  // GLTFExporter may flip normal channels; its image conversion requires a canvas source.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  canvas
    .getContext("2d")!
    .putImageData(
      new ImageData(new Uint8ClampedArray(pixels.buffer as ArrayBuffer), size),
      0,
      0,
    );
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}
/** Tileable pebble grain: creases follow the border between jittered cells. */
function leatherGrain(x: number, y: number, size: number) {
  const cell = 8,
    count = size / cell,
    cx = Math.floor(x / cell),
    cy = Math.floor(y / cell);
  let first = Infinity,
    second = Infinity;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const gx = (cx + i + count) % count,
        gy = (cy + j + count) % count,
        hash =
          (Math.imul(gx + 71, 374761393) ^ Math.imul(gy + 29, 668265263)) >>> 0;
      const px = (cx + i + 0.2 + ((hash % 97) / 97) * 0.6) * cell,
        py = (cy + j + 0.2 + (((hash >>> 9) % 89) / 89) * 0.6) * cell;
      const distance = Math.hypot(px - x, py - y);
      if (distance < first) {
        second = first;
        first = distance;
      } else if (distance < second) second = distance;
    }
  const crease = Math.min(1, (second - first) / 3.5);
  return crease * crease * (3 - 2 * crease);
}
function tiledTexture(
  pixels: Uint8Array,
  size: number,
  name: string,
  repeat: number,
) {
  const texture = pixelTexture(pixels, size);
  texture.name = name;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
/** Keyed by source, which the clone of a resized finish still shares. */
const roughnessSources = new WeakSet<Texture["source"]>();
export const isProceduralRoughnessMap = (texture: Texture | null) =>
  texture !== null && roughnessSources.has(texture.source);
const isArchitectural = (kind: Surface): kind is ArchitecturalSurface =>
  kind in patternSpans;
function architecturalMaps(
  kind: ArchitecturalSurface,
  size?: number,
  grout?: number,
): SurfaceMaps {
  const { color, normal, roughness } = surfacePixels(kind, size, grout),
    side = Math.sqrt(color.length / 4),
    texture = (pixels: Uint8Array, name: string) =>
      tiledTexture(pixels, side, name + kind, 2 / patternSpans[kind]);
  const map = texture(color, "Atelier procedural ");
  map.colorSpace = SRGBColorSpace;
  const maps = {
    map,
    normal: texture(normal, "Atelier normal "),
    roughness: texture(roughness, "Atelier roughness "),
  };
  roughnessSources.add(maps.roughness.source);
  return maps;
}
/** Small, deterministic procedural textures. No external assets or network. */
function makeMaps(kind: Surface): SurfaceMaps {
  if (isArchitectural(kind)) return architecturalMaps(kind);
  const size =
      kind === "smooth"
        ? 4
        : ["linen", "leather", "velvet"].includes(kind)
          ? 256
          : 512,
    pixels = new Uint8Array(size * size * 4);
  let seed = 1947;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const random = noise();
      let v = 1;
      if (kind === "paint") v = 0.99 + random * 0.01;
      else if (kind === "carpet") v = 0.77 + random * 0.2;
      else if (kind === "linen")
        v =
          0.81 +
          (x % 4 < 2 ? 0.07 : 0) +
          (y % 4 < 2 ? 0.07 : 0) +
          random * 0.04;
      else if (kind === "smooth") v = 1;
      else if (kind === "velvet") v = 0.94 + random * 0.055;
      else if (kind === "leather")
        v = 0.93 + leatherGrain(x, y, size) * 0.06 + random * 0.01;
      const i = (y * size + x) * 4;
      pixels[i] =
        pixels[i + 1] =
        pixels[i + 2] =
          Math.round(Math.max(0, Math.min(1, v)) * 255);
      pixels[i + 3] = 255;
    }
  const repeat = kind === "linen" ? 6 : 2;
  const map = tiledTexture(pixels, size, "Atelier procedural " + kind, repeat);
  map.colorSpace = SRGBColorSpace;
  const normalPixels = new Uint8Array(pixels.length);
  const at = (x: number, y: number) =>
    pixels[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 2,
        dy = (at(x, y - 1) - at(x, y + 1)) * 2;
      const length = Math.hypot(dx, dy, 1),
        i = (y * size + x) * 4;
      normalPixels[i] = Math.round(((dx / length) * 0.5 + 0.5) * 255);
      normalPixels[i + 1] = Math.round(((dy / length) * 0.5 + 0.5) * 255);
      normalPixels[i + 2] = Math.round(((1 / length) * 0.5 + 0.5) * 255);
      normalPixels[i + 3] = 255;
    }
  return {
    map,
    normal: tiledTexture(normalPixels, size, "Atelier normal " + kind, repeat),
  };
}
function surfaceMaps(kind: Surface, edit?: MaterialEdit) {
  if (kind === "tiles" && edit?.groutMillimetres !== undefined) {
    // At default repeat the tile pitch is half a metre. Custom maps are always
    // cloned by the caller so cache eviction cannot affect a scene. They stay
    // at 512 px: eight sets are kept and each step of the field makes one.
    const grout = edit.groutMillimetres / (1000 * (edit.tileSize ?? 0.5));
    let maps = tileTextures.get(grout);
    if (!maps) {
      maps = architecturalMaps(kind, 512, grout);
      if (tileTextures.size >= 8) {
        const [old, set] = tileTextures.entries().next().value!;
        tileTextures.delete(old);
        for (const texture of Object.values(set)) texture.dispose();
      }
      tileTextures.set(grout, maps);
    }
    return maps;
  }
  let maps = textures.get(kind);
  if (!maps) {
    maps = makeMaps(kind);
    textures.set(kind, maps);
  }
  return maps;
}
export function applySurface(
  material: MeshStandardMaterial,
  kind?: Surface,
  edit?: MaterialEdit,
  owned?: Texture[],
) {
  if (!kind || kind === "original") return;
  material.userData.atelierSurface = kind;
  let { map, normal, roughness } = surfaceMaps(kind, edit);
  if (
    edit &&
    (edit.tileSize !== undefined ||
      edit.rotation !== undefined ||
      edit.groutMillimetres !== undefined)
  ) {
    map = map.clone();
    normal = normal.clone();
    roughness = roughness?.clone();
    const span = isArchitectural(kind) ? patternSpans[kind] : 1;
    for (const texture of [map, normal, roughness]) {
      if (!texture) continue;
      if (edit.tileSize !== undefined)
        texture.repeat.setScalar(1 / (edit.tileSize * span));
      texture.center.set(0.5, 0.5);
      if (edit.rotation !== undefined)
        texture.rotation = (edit.rotation * Math.PI) / 180;
      // KHR_texture_transform has no pivot. Store the equivalent translation
      // so the published pattern lands on the same spot as the editor.
      texture.updateMatrix();
      texture.offset.set(
        texture.matrix.elements[6],
        texture.matrix.elements[7],
      );
      texture.center.set(0, 0);
      owned?.push(texture);
    }
  }
  material.map = map;
  material.normalMap = normal;
  if (roughness) material.roughnessMap = roughness;
  material.normalScale.setScalar(
    kind === "smooth" ? 0 : ["plaster", "velvet"].includes(kind) ? 0.25 : 0.5,
  );
  material.needsUpdate = true;
}
