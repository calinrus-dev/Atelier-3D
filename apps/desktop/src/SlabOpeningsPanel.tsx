import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import type { RoomConfig } from "../../../packages/document";
import { roomCells } from "../../../packages/document/spatial";
import { NumberField } from "./Fields";

export function SlabOpeningsPanel({
  value,
  onChange,
}: {
  value: RoomConfig;
  onChange: (v: RoomConfig) => void;
}) {
  const [error, setError] = useState("");
  const holes = value.slabOpenings ?? [];
  const set = (next: typeof holes) => {
    try {
      onChange({ ...value, slabOpenings: next });
      setError("");
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <details className="architecture-panel">
      <summary>
        {uiText("Huecos de suelo y techo")} <small>{holes.length}</small>
      </summary>
      {holes.map((hole, i) => (
        <fieldset key={hole.id}>
          <legend>
            {uiText("Hueco")} {i + 1}
          </legend>
          <label>
            {uiText("Abrir en")}
            <select
              value={hole.surface}
              onChange={(e) =>
                set(
                  holes.map((h) =>
                    h.id === hole.id
                      ? { ...h, surface: e.target.value as typeof h.surface }
                      : h,
                  ),
                )
              }
            >
              <option value="floor">{uiText("Suelo")}</option>
              <option value="ceiling">{uiText("Techo")}</option>
              <option value="both">{uiText("Suelo y techo")}</option>
            </select>
          </label>
          <div className="double">
            {(["x", "z", "width", "depth"] as const).map((key, j) => (
              <NumberField
                key={key}
                label={
                  [
                    uiText("Inicio X"),
                    uiText("Inicio Z"),
                    uiText("Ancho"),
                    uiText("Fondo"),
                  ][j]
                }
                unit="m"
                value={hole[key]}
                onChange={(n) =>
                  onChange({
                    ...value,
                    slabOpenings: holes.map((h) =>
                      h.id === hole.id ? { ...h, [key]: n } : h,
                    ),
                  })
                }
              />
            ))}
          </div>
          <button onClick={() => set(holes.filter((h) => h.id !== hole.id))}>
            {uiText("Eliminar hueco")}
          </button>
        </fieldset>
      ))}
      <button
        disabled={holes.length >= 32}
        onClick={() => {
          const c = roomCells(value)[0],
            width = Math.min(1.5, c.width - 0.2),
            depth = Math.min(2.8, c.depth - 0.2);
          set([
            ...holes,
            {
              id: crypto.randomUUID(),
              x: c.x + (c.width - width) / 2,
              z: c.z + (c.depth - depth) / 2,
              width,
              depth,
              surface: "ceiling",
            },
          ]);
        }}
      >
        {uiText("+ Añadir hueco")}
      </button>
      <p className="field-help">
        {uiText(
          "Las medidas se toman desde el centro de la estancia. Sitúa el mismo hueco en el suelo de la planta superior para conectar ambas.",
        )}
      </p>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
