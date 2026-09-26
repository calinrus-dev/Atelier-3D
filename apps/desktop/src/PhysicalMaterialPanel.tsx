import { MeshPhysicalMaterial, type MeshStandardMaterial } from "three";
import type { MaterialEdit } from "../../../packages/document";
import { NumberField } from "./Fields";
import { ColorField } from "../../../packages/ui/ColorField";

export function PhysicalMaterialPanel({
  material,
  change,
}: {
  material: MeshStandardMaterial;
  change: (value: Partial<MaterialEdit>) => void;
}) {
  const physical =
    material instanceof MeshPhysicalMaterial ? material : undefined;
  return (
    <details className="architecture-panel">
      <summary>Propiedades físicas</summary>
      <div className="inspector-actions">
        <button
          onClick={() =>
            change({
              transmission: 0.96,
              roughness: 0.08,
              metalness: 0,
              ior: 1.5,
              thickness: 0.006,
              attenuationColor: "#ffffff",
              attenuationDistance: 10,
            })
          }
        >
          Vidrio
        </button>
        <button
          onClick={() =>
            change({
              transmission: 0,
              roughness: 0.2,
              metalness: 0,
              clearcoat: 1,
              clearcoatRoughness: 0.08,
            })
          }
        >
          Lacado
        </button>
        <button
          onClick={() =>
            change({
              transmission: 0,
              clearcoat: 0,
              metalness: 1,
              roughness: 0.24,
            })
          }
        >
          Metal cepillado
        </button>
      </div>
      <div className="double">
        <NumberField
          label="Transmisión"
          value={physical?.transmission ?? 0}
          min={0}
          max={1}
          onChange={(transmission) => change({ transmission })}
        />
        <NumberField
          label="Índice de refracción"
          value={physical?.ior ?? 1.5}
          min={1}
          max={2.33}
          onChange={(ior) => change({ ior })}
        />
        <NumberField
          label="Espesor óptico · m"
          value={physical?.thickness ?? 0}
          min={0}
          max={10}
          onChange={(thickness) => change({ thickness })}
        />
        <NumberField
          label="Barniz"
          value={physical?.clearcoat ?? 0}
          min={0}
          max={1}
          onChange={(clearcoat) => change({ clearcoat })}
        />
        <NumberField
          label="Rugosidad del barniz"
          value={physical?.clearcoatRoughness ?? 0}
          min={0}
          max={1}
          onChange={(clearcoatRoughness) => change({ clearcoatRoughness })}
        />
        <NumberField
          label="Relieve"
          value={material.normalScale.x}
          min={0}
          max={3}
          onChange={(normalStrength) => change({ normalStrength })}
        />
      </div>
      {!!physical?.transmission && (
        <>
          <ColorField
            label="Absorción del vidrio"
            value={`#${physical.attenuationColor.getHexString()}`}
            onChange={(attenuationColor) => change({ attenuationColor })}
          />
          <NumberField
            label="Distancia de absorción · m"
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
        label="Color de emisión"
        value={`#${material.emissive.getHexString()}`}
        onChange={(emissive) => change({ emissive })}
      />
      <NumberField
        label="Intensidad de emisión"
        value={material.emissiveIntensity}
        min={0}
        max={100}
        onChange={(emissiveIntensity) => change({ emissiveIntensity })}
      />
      <small>
        La emisión ilumina otras superficies al calcular la luz indirecta o
        capturar una foto HD.
      </small>
    </details>
  );
}
