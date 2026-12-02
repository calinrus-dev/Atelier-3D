import {
  Color,
  MathUtils,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Material,
} from "three";
import type { MaterialEdit } from "../document";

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
  }
}
