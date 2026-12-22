import { t as uiText } from "../../../packages/i18n";
import {
  MathUtils,
  MeshPhysicalMaterial,
  type MeshStandardMaterial,
} from "three";
import type { MaterialEdit } from "../../../packages/document";
import { opticalMaterialPresets } from "../../../packages/scene-core/physical-material";
import { NumberField } from "./Fields";
import { ColorField } from "../../../packages/ui/ColorField";

export function PhysicalMaterialPanel({
  material,
  canBrush,
  change,
}: {
  material: MeshStandardMaterial;
  canBrush: boolean;
  change: (value: Partial<MaterialEdit>) => void;
}) {
  const physical =
    material instanceof MeshPhysicalMaterial ? material : undefined;
  return (
    <details className="architecture-panel">
      <summary>{uiText("Propiedades físicas")}</summary>
      <div className="inspector-actions">
        <button
          onClick={() => change(opticalMaterialPresets.architecturalGlass)}
        >
          {uiText("Vidrio")}
        </button>
        <button onClick={() => change(opticalMaterialPresets.clearWater)}>
          {uiText("Agua clara")}
        </button>
        <button onClick={() => change(opticalMaterialPresets.poolWater)}>
          {uiText("Agua estanque")}
        </button>
        <button onClick={() => change(opticalMaterialPresets.chromeMirror)}>
          {uiText("Espejo / Cromo")}
        </button>
        <button
          onClick={() =>
            change({
              transmission: 0,
              roughness: 0.2,
              metalness: 0,
              clearcoat: 1,
              clearcoatRoughness: 0.08,
              anisotropy: 0,
              sheenColor: "#000000",
            })
          }
        >
          {uiText("Lacado")}
        </button>
        <button
          disabled={!canBrush}
          onClick={() =>
            change({
              transmission: 0,
              clearcoat: 0,
              metalness: 1,
              roughness: 0.24,
              anisotropy: 0.8,
              anisotropyRotationDegrees: 0,
              sheenColor: "#000000",
            })
          }
        >
          {uiText("Metal cepillado")}
        </button>
        <button
          onClick={() =>
            change({
              transmission: 0,
              clearcoat: 0,
              metalness: 0,
              roughness: 0.85,
              anisotropy: 0,
              sheenColor: "#d8d1c6",
              sheenRoughness: 0.65,
            })
          }
        >
          {uiText("Tejido")}
        </button>
      </div>
      <div className="double">
        <NumberField
          label={uiText("Anisotropía")}
          min={0}
          max={1}
          disabled={!canBrush}
          value={physical?.anisotropy ?? 0}
          onChange={(anisotropy) => change({ anisotropy })}
        />
        {!!physical?.anisotropy && (
          <NumberField
            label={uiText("Dirección del cepillado")}
            min={0}
            max={360}
            unit="°"
            value={MathUtils.euclideanModulo(
              MathUtils.radToDeg(physical.anisotropyRotation),
              360,
            )}
            onChange={(anisotropyRotationDegrees) =>
              change({ anisotropyRotationDegrees })
            }
          />
        )}
        <ColorField
          label={uiText("Color del brillo textil")}
          value={
            physical?.sheen
              ? `#${physical.sheenColor.getHexString()}`
              : "#000000"
          }
          onChange={(sheenColor) => change({ sheenColor })}
        />
        {!!physical?.sheen && (
          <NumberField
            label={uiText("Rugosidad del tejido")}
            min={0}
            max={1}
            value={physical.sheenRoughness}
            onChange={(sheenRoughness) => change({ sheenRoughness })}
          />
        )}
        <NumberField
          label={uiText("Transmisión")}
          value={physical?.transmission ?? 0}
          min={0}
          max={1}
          onChange={(transmission) => change({ transmission })}
        />
        <NumberField
          label={uiText("Índice de refracción")}
          value={physical?.ior ?? 1.5}
          min={1}
          max={2.33}
          onChange={(ior) => change({ ior })}
        />
        <NumberField
          label={uiText("Espesor óptico · m")}
          value={physical?.thickness ?? 0}
          min={0}
          max={10}
          onChange={(thickness) => change({ thickness })}
        />
        <NumberField
          label={uiText("Barniz")}
          value={physical?.clearcoat ?? 0}
          min={0}
          max={1}
          onChange={(clearcoat) => change({ clearcoat })}
        />
        <NumberField
          label={uiText("Rugosidad del barniz")}
          value={physical?.clearcoatRoughness ?? 0}
          min={0}
          max={1}
          onChange={(clearcoatRoughness) => change({ clearcoatRoughness })}
        />
        <NumberField
          label={uiText("Relieve")}
          value={material.normalScale.x}
          min={0}
          max={3}
          onChange={(normalStrength) => change({ normalStrength })}
        />
      </div>
      {!!physical?.anisotropy && (
        <small>
          {uiText(
            "La foto HD representa el cepillado con un reflejo uniforme.",
          )}
        </small>
      )}
      {!!physical?.transmission && (
        <>
          <ColorField
            label={uiText("Absorción del vidrio")}
            value={`#${physical.attenuationColor.getHexString()}`}
            onChange={(attenuationColor) => change({ attenuationColor })}
          />
          <NumberField
            label={uiText("Distancia de absorción · m")}
            value={
              Number.isFinite(physical.attenuationDistance)
                ? physical.attenuationDistance
                : 100
            }
            min={0.001}
            max={100}
            onChange={(attenuationDistance) => change({ attenuationDistance })}
          />
        </>
      )}
      <ColorField
        label={uiText("Color de emisión")}
        value={`#${material.emissive.getHexString()}`}
        onChange={(emissive) => change({ emissive })}
      />
      <NumberField
        label={uiText("Intensidad de emisión")}
        value={material.emissiveIntensity}
        min={0}
        max={100}
        onChange={(emissiveIntensity) => change({ emissiveIntensity })}
      />
      <small>
        {uiText(
          "La emisión ilumina otras superficies al calcular la luz indirecta o capturar una foto HD.",
        )}
      </small>
    </details>
  );
}
