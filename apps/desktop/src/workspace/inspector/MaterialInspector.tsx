import { t as uiText } from "../../../../../packages/i18n";
import {
  type Surface,
  surfacePresets,
} from "../../../../../packages/scene-core/surfaces";
import { NumberField } from "../../Fields";
import { ColorField } from "../../../../../packages/ui/ColorField";
import { PhysicalMaterialPanel } from "../../PhysicalMaterialPanel";
import { TextureMapsPanel } from "../../TextureMapsPanel";
import type { EditorSession } from "../useEditorSession";
import { Mesh } from "three";
import type { Selection } from "../useSelection";
import type { NavigationState } from "../useNavigationState";
import type { Transforms } from "../useTransforms";
import type { Options } from "../useOptions";
import type { WorkspaceLayout } from "../useWorkspaceLayout";

type Input = Pick<
  Selection,
  "isMesh" | "materials" | "material" | "selected" | "object"
> &
  Pick<EditorSession, "doc" | "state"> &
  Pick<NavigationState, "slot" | "setSlot"> &
  Pick<Transforms, "updateNode"> &
  Pick<Options, "setOptionType" | "setOptionName"> &
  Pick<WorkspaceLayout, "setDialog">;

export function MaterialInspector(props: Input) {
  const {
    isMesh,
    materials,
    material,
    selected,
    doc,
    state,
    object,
    slot,
    setSlot,
    updateNode,
    setOptionType,
    setOptionName,
    setDialog,
  } = props;
  if (!selected) return null;
  return (
    <section>
      <h3>{uiText("Apariencia")}</h3>
      {isMesh ? (
        <>
          <label>
            {uiText("Superficie")}
            <select
              value={slot}
              onChange={(e) => setSlot(Number(e.target.value))}
            >
              {materials.map((m, i) => (
                <option key={i} value={i}>
                  {m.name || uiText("Material {0}", [i + 1])} · {i + 1}
                </option>
              ))}
            </select>
          </label>
          {material && (
            <>
              <label>
                {uiText("Textura y relieve")}
                <select
                  aria-label={uiText("Textura y relieve")}
                  value={
                    selected.materials[String(slot)]?.surface ?? "original"
                  }
                  onChange={(e) =>
                    updateNode(selected.id, (n) => {
                      const surface = e.target.value as Surface;
                      n.materials[String(slot)] = {
                        ...n.materials[String(slot)],
                        surface,
                        ...(surface === "original"
                          ? {}
                          : {
                              color: surfacePresets.find(
                                (p) => p.id === surface,
                              )?.color,
                              tileSize: surfacePresets.find(
                                (p) => p.id === surface,
                              )?.tileSize,
                              roughness:
                                surfacePresets.find((p) => p.id === surface)
                                  ?.roughness ?? 0.8,
                              metalness: 0,
                            }),
                      };
                    })
                  }
                >
                  <option value="original">
                    {uiText("Original del modelo")}
                  </option>
                  {surfacePresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <details className="material-gallery">
                <summary>{uiText("Ver revestimientos")}</summary>
                <div className="surface-grid">
                  {surfacePresets.map((p) => (
                    <button
                      key={p.id}
                      title={p.use}
                      aria-label={uiText("Aplicar {0}", [p.name])}
                      onClick={() =>
                        updateNode(selected.id, (n) => {
                          n.materials[String(slot)] = {
                            surface: p.id,
                            color: p.color,
                            roughness: p.roughness,
                            tileSize: p.tileSize,
                            metalness: 0,
                          };
                        })
                      }
                    >
                      <img src={`./materials/${p.id}.png`} alt="" />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </details>
              {
                <div className="double">
                  <NumberField
                    label={
                      selected.surfaceRole
                        ? uiText("Tamaño de patrón")
                        : uiText("Escala de textura")
                    }
                    unit={selected.surfaceRole ? "m" : ""}
                    value={selected.materials[String(slot)]?.tileSize ?? 1}
                    onChange={(v) => {
                      if (v < 0.05 || v > 10)
                        throw Error(uiText("Tamaño entre 0,05 y 10"));
                      updateNode(selected.id, (n) => {
                        n.materials[String(slot)] = {
                          ...n.materials[String(slot)],
                          tileSize: v,
                        };
                      });
                    }}
                  />
                  <NumberField
                    label={uiText("Giro de textura")}
                    unit="°"
                    value={selected.materials[String(slot)]?.rotation ?? 0}
                    onChange={(v) =>
                      updateNode(selected.id, (n) => {
                        n.materials[String(slot)] = {
                          ...n.materials[String(slot)],
                          rotation: ((v % 360) + 360) % 360,
                        };
                      })
                    }
                  />
                </div>
              }
              <ColorField
                label={uiText("Color del material")}
                value={`#${material.color.getHexString()}`}
                onChange={(color) =>
                  updateNode(selected.id, (n) => {
                    n.materials[String(slot)] = {
                      ...n.materials[String(slot)],
                      color,
                    };
                  })
                }
              />
              <label>
                {uiText("Rugosidad")}
                <input
                  aria-label={uiText("Rugosidad")}
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={material.roughness}
                  onChange={(e) =>
                    updateNode(selected.id, (n) => {
                      n.materials[String(slot)] = {
                        ...n.materials[String(slot)],
                        roughness: Number(e.target.value),
                      };
                    })
                  }
                />
              </label>
              <label>
                {uiText("Metal")}
                <input
                  aria-label={uiText("Metal")}
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={material.metalness}
                  onChange={(e) =>
                    updateNode(selected.id, (n) => {
                      n.materials[String(slot)] = {
                        ...n.materials[String(slot)],
                        metalness: Number(e.target.value),
                      };
                    })
                  }
                />
              </label>
              <PhysicalMaterialPanel
                material={material}
                change={(patch) =>
                  updateNode(selected.id, (n) => {
                    n.materials[String(slot)] = {
                      ...n.materials[String(slot)],
                      ...patch,
                    };
                  })
                }
              />
              {doc && (
                <TextureMapsPanel
                  doc={doc}
                  node={selected}
                  slot={slot}
                  material={material}
                  hasUV={
                    object instanceof Mesh &&
                    !!object.geometry.getAttribute("uv")
                  }
                  commit={state.commit}
                />
              )}
            </>
          )}
        </>
      ) : (
        <p>
          {uiText(
            "Selecciona una superficie en el árbol o directamente en el visor para editar su material.",
          )}
        </p>
      )}
      <button
        onClick={() => {
          setOptionType(isMesh ? "color" : "visibility");
          setOptionName(selected.name);
          setDialog("option");
        }}
      >
        {uiText("+ Crear variante")}
      </button>
    </section>
  );
}
