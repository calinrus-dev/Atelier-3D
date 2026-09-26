import { t as uiText } from "../i18n";
import {
  DataTexture,
  EquirectangularReflectionMapping,
  FloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  RGBAFormat,
  type Object3D,
} from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
const textures = new WeakMap<Object3D, DataTexture>();
export const getEnvironmentTexture = (root?: Object3D) =>
  root ? textures.get(root) : undefined;
export const setEnvironmentTexture = (root: Object3D, texture: DataTexture) =>
  textures.set(root, texture);
export function parseEnvironment(bytes: ArrayBuffer) {
  if (bytes.byteLength > 50 * 1024 * 1024)
    throw Error(uiText("El HDR admite hasta 50 MB."));
  const header = new TextDecoder().decode(
    new Uint8Array(bytes, 0, Math.min(4096, bytes.byteLength)),
  );
  const dimensions = header.match(/\n-Y (\d+) \+X (\d+)\s/);
  if (!header.startsWith("#?RADIANCE") && !header.startsWith("#?RGBE"))
    throw Error(uiText("Se requiere un entorno Radiance HDR."));
  if (!dimensions)
    throw Error(
      uiText("Orientación HDR no compatible. Exporta una panorámica -Y +X."),
    );
  const height = Number(dimensions[1]),
    width = Number(dimensions[2]);
  if (
    !height ||
    !width ||
    width > 8192 ||
    height > 8192 ||
    width * height > 8388608
  )
    throw Error(
      uiText("El entorno admite hasta 8 megapíxeles y 8192 píxeles por lado."),
    );
  const parsed = new HDRLoader().setDataType(FloatType).parse(bytes);
  if (
    !parsed ||
    !(parsed.data instanceof Float32Array) ||
    parsed.width !== width ||
    parsed.height !== height
  )
    throw Error(uiText("HDR incompleto."));
  // PMREM's minimum cube face is 16 px; pad tiny HDR fixtures without changing radiance.
  const w = Math.max(64, width),
    h = Math.max(32, height);
  let data = parsed.data;
  if (w !== width || h !== height) {
    data = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const src =
            (Math.floor((y * height) / h) * width +
              Math.floor((x * width) / w)) *
            4,
          dst = (y * w + x) * 4;
        for (let c = 0; c < 4; c++) data[dst + c] = parsed.data[src + c];
      }
  }
  const texture = new DataTexture(data, w, h, RGBAFormat, FloatType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.flipY = true;
  texture.needsUpdate = true;
  return texture;
}
