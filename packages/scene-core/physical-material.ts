import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  type Material,
  type Object3D,
} from "three";
import type { MaterialEdit } from "../document";

let sharedLiquidNormal: DataTexture | null = null;

/** Tileable procedural water normal map generated without DOM/canvas dependencies. */
export function createLiquidNormalMap(size = 128): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const twoPi = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = (y / size) * twoPi;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * twoPi;
      // Four periodic wave harmonics for seamless tiling.
      const dx =
        0.24 * Math.cos(u * 2 + v) +
        0.16 * Math.cos(u * 3 - v * 2) +
        0.12 * Math.cos(u * 5 + v * 3) +
        0.08 * Math.cos(u * 7 - v * 5);
      const dy =
        0.22 * Math.sin(u + v * 2) -
        0.15 * Math.sin(u * 2 - v * 3) +
        0.11 * Math.sin(u * 3 + v * 5) -
        0.07 * Math.sin(u * 5 - v * 7);
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      data[i] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function liquidNormalTemplate(): DataTexture {
  if (!sharedLiquidNormal) sharedLiquidNormal = createLiquidNormalMap();
  return sharedLiquidNormal;
}

export const opticalMaterialPresets: Record<string, Partial<MaterialEdit>> = {
  architecturalGlass: {
    color: "#eef6f8",
    transmission: 0.9,
    roughness: 0.04,
    metalness: 0,
    ior: 1.52,
    thickness: 0.025,
    clearcoat: 0.35,
    clearcoatRoughness: 0.04,
    anisotropy: 0,
    sheenColor: "#000000",
    attenuationColor: "#d9ecef",
    attenuationDistance: 2.2,
    liquid: { enabled: false },
  },
  frostedGlass: {
    color: "#e9f0f2",
    transmission: 0.78,
    roughness: 0.32,
    metalness: 0,
    ior: 1.5,
    thickness: 0.03,
    clearcoat: 0.1,
    clearcoatRoughness: 0.25,
    anisotropy: 0,
    sheenColor: "#000000",
    attenuationColor: "#e2ecef",
    attenuationDistance: 1.5,
    liquid: { enabled: false },
  },
  clearWater: {
    color: "#d4eef4",
    transmission: 0.94,
    roughness: 0.03,
    metalness: 0,
    ior: 1.333,
    thickness: 0.45,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    anisotropy: 0,
    sheenColor: "#000000",
    attenuationColor: "#8ed3e0",
    attenuationDistance: 1.8,
    normalStrength: 0.28,
    liquid: { enabled: true, speed: 0.35, scale: 3 },
  },
  poolWater: {
    color: "#7dd4e4",
    transmission: 0.86,
    roughness: 0.05,
    metalness: 0,
    ior: 1.333,
    thickness: 1.2,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    anisotropy: 0,
    sheenColor: "#000000",
    attenuationColor: "#2e9fb8",
    attenuationDistance: 1.4,
    normalStrength: 0.42,
    liquid: { enabled: true, speed: 0.55, scale: 4.5 },
  },
  chromeMirror: {
    color: "#eef1f4",
    transmission: 0,
    roughness: 0.03,
    metalness: 1,
    clearcoat: 0.4,
    clearcoatRoughness: 0.03,
    anisotropy: 0,
    sheenColor: "#000000",
    liquid: { enabled: false },
  },
};

export function editableMaterial(
  source: Material,
  edit?: MaterialEdit,
): Material {
  if (
    !(source instanceof MeshStandardMaterial) ||
    source instanceof MeshPhysicalMaterial ||
    !edit ||
    ![
      edit.transmission,
      edit.ior,
      edit.thickness,
      edit.clearcoat,
      edit.clearcoatRoughness,
      edit.anisotropy,
      edit.anisotropyRotationDegrees,
      edit.sheenColor,
      edit.sheenRoughness,
      edit.attenuationColor,
      edit.attenuationDistance,
      edit.liquid?.enabled ? true : undefined,
    ].some((v) => v !== undefined)
  )
    return source.clone();
  const material = new MeshPhysicalMaterial();
  MeshStandardMaterial.prototype.copy.call(material, source);
  material.defines = { STANDARD: "", PHYSICAL: "" };
  return material;
}

export function applyPhysicalMaterial(
  material: MeshStandardMaterial,
  edit: MaterialEdit,
) {
  if (edit.emissive !== undefined) material.emissive.set(edit.emissive);
  if (edit.emissiveIntensity !== undefined)
    material.emissiveIntensity = edit.emissiveIntensity;
  if (edit.normalStrength !== undefined)
    material.normalScale.setScalar(edit.normalStrength);
  if (material instanceof MeshPhysicalMaterial) {
    for (const key of [
      "transmission",
      "ior",
      "thickness",
      "clearcoat",
      "clearcoatRoughness",
      "anisotropy",
      "sheenRoughness",
    ] as const)
      if (edit[key] !== undefined) material[key] = edit[key];
    if (edit.anisotropyRotationDegrees !== undefined)
      material.anisotropyRotation = MathUtils.degToRad(
        edit.anisotropyRotationDegrees,
      );
    if (edit.sheenColor !== undefined) {
      material.sheenColor.set(edit.sheenColor);
      // glTF stores the sheen contribution in the colour factor.
      material.sheen = material.sheenColor.getHex() === 0 ? 0 : 1;
    }
    if (edit.attenuationColor !== undefined)
      material.attenuationColor.copy(new Color(edit.attenuationColor));
    if (edit.attenuationDistance !== undefined)
      material.attenuationDistance = edit.attenuationDistance;
    if (edit.liquid?.enabled) {
      const scale = edit.liquid.scale ?? 3;
      const speed = edit.liquid.speed ?? 0.35;
      if (!material.normalMap || !material.userData.atelierLiquidOwned) {
        const normal = liquidNormalTemplate().clone();
        normal.needsUpdate = true;
        normal.repeat.set(scale, scale);
        material.normalMap = normal;
        material.userData.atelierLiquidOwned = true;
      } else {
        material.normalMap.repeat.set(scale, scale);
      }
      if (edit.ior === undefined) material.ior = 1.333;
      if (edit.normalStrength === undefined) material.normalScale.setScalar(0.3);
      material.userData.atelierLiquid = { speed, scale };
      material.needsUpdate = true;
    } else if (edit.liquid && !edit.liquid.enabled) {
      if (material.userData.atelierLiquidOwned && material.normalMap) {
        material.normalMap.dispose();
        material.normalMap = null;
        material.userData.atelierLiquidOwned = false;
      }
      delete material.userData.atelierLiquid;
      material.needsUpdate = true;
    }
  }
}

/** Advance animated water ripples in place; returns true when any liquid surface updated. */
export function animateLiquidMaterials(
  root: Object3D,
  elapsedSeconds: number,
  reducedMotion = false,
): boolean {
  let updated = false;
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const materials = Array.isArray(obj.material)
      ? obj.material
      : [obj.material];
    for (const mat of materials) {
      const liquid = mat?.userData?.atelierLiquid as
        | { speed: number; scale: number }
        | undefined;
      if (!liquid || !("normalMap" in mat) || !mat.normalMap) continue;
      if (reducedMotion || liquid.speed <= 0) continue;
      const drift = elapsedSeconds * liquid.speed * 0.08;
      mat.normalMap.offset.set(drift % 1, (drift * 0.63) % 1);
      updated = true;
    }
  });
  return updated;
}
