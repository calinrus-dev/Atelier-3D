import { t as uiText } from "../../../packages/i18n";
import type { RoomConfig } from "../../../packages/document";
import { roomConfigSchema } from "../../../packages/document";
import {
  roomCells,
  roomArea,
  roomTiles,
  validateRoomShape,
  stabilizeWalls,
} from "../../../packages/document/spatial";
import { NumberField } from "./Fields";
import { SlabOpeningsPanel } from "./SlabOpeningsPanel";
export function RoomControls({
  value,
  onChange,
}: {
  value: RoomConfig;
  onChange: (v: RoomConfig) => void;
}) {
  const set = (v: RoomConfig) => {
    const next = stabilizeWalls(value, v);
    validateRoomShape(next);
    onChange(roomConfigSchema.parse(next));
  };
  const minX = Math.min(...roomCells(value).map((c) => c.x)),
    minZ = Math.min(...roomCells(value).map((c) => c.z));
  const w = value.width,
    d = value.depth,
    factor = Math.min(220 / w, 155 / d);
  return (
    <div className="room-editor">
      <div className="room-plan">
        <svg
          viewBox="0 0 300 240"
          role="img"
          aria-label={uiText("Planta de {0} por {1} metros", [w, d])}
        >
          <defs>
            <pattern
              id="plan-grid"
              width="12"
              height="12"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M12 0H0V12"
                fill="none"
                stroke="currentColor"
                opacity=".1"
              />
            </pattern>
          </defs>
          <rect width="300" height="240" fill="url(#plan-grid)" />
          <g
            transform={`translate(${150 - (w * factor) / 2} ${110 - (d * factor) / 2})`}
          >
            <rect
              width={value.cells ? 0 : w * factor}
              height={value.cells ? 0 : d * factor}
              fill="var(--selected)"
              stroke="var(--border)"
            />
            {value.cells &&
              roomCells(value).map((c, i) => (
                <rect
                  key={i}
                  x={(c.x - minX) * factor}
                  y={(c.z - minZ) * factor}
                  width={c.width * factor}
                  height={c.depth * factor}
                  fill="var(--selected)"
                />
              ))}
            {value.cells &&
              roomTiles(value).edges.map((e) => (
                <path
                  key={e.id}
                  d={`M${(e.x - minX) * factor} ${(e.z - minZ) * factor} l${e.horizontal ? e.length * factor : 0} ${e.horizontal ? 0 : e.length * factor}`}
                  stroke="var(--accent)"
                  strokeWidth="4"
                />
              ))}
            {!value.cells &&
              value.walls.map(
                (visible, i) =>
                  visible && (
                    <path
                      key={i}
                      d={
                        [
                          `M0 0H${w * factor}`,
                          `M${w * factor} 0V${d * factor}`,
                          `M0 ${d * factor}H${w * factor}`,
                          `M0 0V${d * factor}`,
                        ][i]
                      }
                      stroke="var(--accent)"
                      strokeWidth="5"
                    />
                  ),
              )}
          </g>
          <text x="150" y="225" textAnchor="middle" fill="currentColor">
            {w.toFixed(2)} × {d.toFixed(2)} m
          </text>
          <text x="150" y="123" textAnchor="middle" fill="currentColor">
            {roomArea(value).toFixed(1)} m²
          </text>
        </svg>
        <small>
          {uiText("Medidas interiores · Altura libre")}{" "}
          {value.height.toFixed(2)} m
        </small>
      </div>
      <div className="room-fields">
        {value.cells && (
          <p className="field-help">
            {uiText(
              "Planta combinada: la envolvente no escala los muebles. Altura, espesor y huecos siguen siendo editables.",
            )}
          </p>
        )}
        <div className="double">
          {(["width", "depth", "height", "thickness"] as const).map((k, i) => (
            <NumberField
              key={k}
              label={
                [
                  uiText("Ancho interior"),
                  uiText("Fondo interior"),
                  uiText("Altura libre"),
                  uiText("Espesor de pared"),
                ][i]
              }
              unit="m"
              disabled={!!value.cells && (k === "width" || k === "depth")}
              value={value[k]}
              onChange={(n) => set({ ...value, [k]: n })}
            />
          ))}
        </div>
        <fieldset>
          <legend>{uiText("Paredes")}</legend>
          <div className="wall-toggles">
            {[
              uiText("Norte"),
              uiText("Este"),
              uiText("Sur"),
              uiText("Oeste"),
            ].map((label, i) => (
              <label className="check" key={label}>
                <input
                  type="checkbox"
                  checked={value.walls[i]}
                  onChange={(e) => {
                    const walls = [...value.walls] as RoomConfig["walls"];
                    walls[i] = e.target.checked;
                    set({ ...value, walls });
                  }}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="check">
          <input
            type="checkbox"
            checked={value.ceiling}
            onChange={(e) => set({ ...value, ceiling: e.target.checked })}
          />
          {uiText("Incluir techo")}
        </label>
        <SlabOpeningsPanel value={value} onChange={set} />
        <p className="field-help">
          {uiText(
            "La vista abierta oculta las caras que tapan el interior. El recorrido muestra la estancia completa.",
          )}
        </p>
      </div>
    </div>
  );
}
