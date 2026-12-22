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
type SurfaceMaps = { map: Texture; normal: Texture };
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
      new ImageData(new Uint8ClampedArray(pixels), size, size),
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
/** Small, deterministic procedural textures. No external assets or network. */
function makeMaps(kind: Surface, groutPixels = 3): SurfaceMaps {
  const size =
      kind === "smooth"
        ? 4
        : ["oak", "linen", "plaster", "stone", "leather", "velvet"].includes(
              kind,
            )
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
      if (kind === "oak") {
        const wave = Math.sin(
          x * 0.58 + Math.sin(y * 0.037) * 1.6 + Math.sin(x * 0.041) * 3,
        );
        const seam = x % 64 < 2 ? 0.65 : 1;
        v = (0.88 + wave * 0.055 + random * 0.07) * seam;
      } else if (kind === "parquet") {
        const block = 128,
          horizontal =
            (Math.floor(x / block) + Math.floor(y / block)) % 2 === 0;
        const u = horizontal ? x : y,
          vv = horizontal ? y : x;
        v =
          (0.86 +
            Math.sin(u * 0.4 + Math.sin(vv * 0.05)) * 0.045 +
            random * 0.065) *
          (vv % 32 < 1 || u % 128 < 1 ? 0.65 : 1);
      } else if (kind === "tiles") {
        const face = 0.93 + random * 0.018;
        const grout = Math.max(0, Math.min(1, groutPixels - Math.min(x, y)));
        v = face + (0.52 - face) * grout;
      } else if (kind === "marble")
        v =
          0.96 -
          Math.pow(
            (Math.sin(x * 0.043 + Math.sin(y * 0.026) * 4) + 1) / 2,
            22,
          ) *
            0.28 +
          random * 0.018;
      else if (kind === "concrete")
        v =
          0.89 +
          Math.sin(x * 0.031) * Math.cos(y * 0.027) * 0.025 +
          random * 0.08;
      else if (kind === "paint") v = 0.99 + random * 0.01;
      else if (kind === "carpet") v = 0.77 + random * 0.2;
      else if (kind === "brick") {
        const shift = Math.floor(y / 86) % 2 ? 64 : 0;
        v = y % 86 < 6 || (x + shift) % 128 < 5 ? 0.56 : 0.87 + random * 0.12;
      } else if (kind === "terrazzo") {
        const cx = Math.floor(x / 21),
          cy = Math.floor(y / 21),
          hash = (Math.imul(cx + 37, 15731) ^ Math.imul(cy + 17, 789221)) >>> 0;
        const dx = (x % 21) - 5 - (hash % 10),
          dy = (y % 21) - 5 - ((hash >>> 5) % 10);
        v =
          Math.abs(dx) * 0.8 + Math.abs(dy) * 1.1 < (hash % 5) + 3
            ? 0.48 + (hash % 40) / 100
            : 0.94 + random * 0.035;
      } else if (kind === "linen")
        v =
          0.81 +
          (x % 4 < 2 ? 0.07 : 0) +
          (y % 4 < 2 ? 0.07 : 0) +
          random * 0.04;
      else if (kind === "plaster") v = 0.93 + random * 0.07;
      else if (kind === "smooth") v = 1;
      else if (kind === "velvet") v = 0.94 + random * 0.055;
      else if (kind === "leather")
        v = 0.93 + leatherGrain(x, y, size) * 0.06 + random * 0.01;
      else
        v =
          0.83 +
          random * 0.12 +
          Math.sin(x * 0.06 + Math.sin(y * 0.032) * 3) * 0.04;
      const i = (y * size + x) * 4;
      pixels[i] =
        pixels[i + 1] =
        pixels[i + 2] =
          Math.round(Math.max(0, Math.min(1, v)) * 255);
      pixels[i + 3] = 255;
    }
  const map = pixelTexture(pixels, size);
  map.name = "Atelier procedural " + kind;
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(kind === "linen" ? 6 : 2, kind === "linen" ? 6 : 2);
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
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
  const normal = pixelTexture(normalPixels, size);
  normal.name = "Atelier normal " + kind;
  normal.wrapS = normal.wrapT = RepeatWrapping;
  normal.repeat.copy(map.repeat);
  normal.generateMipmaps = true;
  normal.minFilter = LinearMipmapLinearFilter;
  normal.magFilter = LinearFilter;
  normal.anisotropy = 4;
  normal.needsUpdate = true;
  return { map, normal };
}
function surfaceMaps(kind: Surface, edit?: MaterialEdit) {
  if (kind === "tiles" && edit?.groutMillimetres !== undefined) {
    // At default repeat 2 the tile pitch is half a metre. Custom maps are
    // always cloned by the caller so cache eviction cannot affect a scene.
    const pixels =
      (512 * edit.groutMillimetres) / (1000 * (edit.tileSize ?? 0.5));
    let maps = tileTextures.get(pixels);
    if (!maps) {
      maps = makeMaps(kind, pixels);
      if (tileTextures.size >= 8) {
        const [old, pair] = tileTextures.entries().next().value!;
        tileTextures.delete(old);
        pair.map.dispose();
        pair.normal.dispose();
      }
      tileTextures.set(pixels, maps);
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
  const maps = surfaceMaps(kind, edit);
  material.map = maps.map;
  material.normalMap = maps.normal;
  if (
    edit &&
    (edit.tileSize !== undefined ||
      edit.rotation !== undefined ||
      edit.groutMillimetres !== undefined)
  ) {
    material.map = material.map.clone();
    material.normalMap = material.normalMap.clone();
    for (const map of [material.map, material.normalMap]) {
      if (edit.tileSize !== undefined) map.repeat.setScalar(1 / edit.tileSize);
      map.center.set(0.5, 0.5);
      if (edit.rotation !== undefined)
        map.rotation = (edit.rotation * Math.PI) / 180;
      // KHR_texture_transform has no pivot. Store the equivalent translation
      // so the published pattern lands on the same spot as the editor.
      map.updateMatrix();
      map.offset.set(map.matrix.elements[6], map.matrix.elements[7]);
      map.center.set(0, 0);
      owned?.push(map);
    }
  }
  material.normalScale.setScalar(
    kind === "smooth" ? 0 : ["plaster", "velvet"].includes(kind) ? 0.25 : 0.5,
  );
  material.needsUpdate = true;
}
