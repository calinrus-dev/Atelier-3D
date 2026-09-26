import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import type { RoomConfig } from "../../../packages/document";
import {
  roomTiles,
  edgeForOpening,
  validateRoomShape,
  type Opening,
} from "../../../packages/document/spatial";
import { NumberField } from "./Fields";
const names = { north: "Norte", south: "Sur", east: "Este", west: "Oeste" };
export function OpeningControls({
  config,
  onChange,
}: {
  config: RoomConfig;
  onChange: (c: RoomConfig) => void;
}) {
  const edges = roomTiles(config).edges;
  const [wall, setWall] = useState(""),
    [kind, setKind] = useState<Opening["kind"]>("door"),
    [error, setError] = useState("");
  const edge = edges.find((e) => e.id === wall) ?? edges[0];
  const change = (openings: Opening[]) => {
    const next = { ...config, openings };
    try {
      validateRoomShape(next);
      onChange(next);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };
  const act = (f: () => void) => {
    try {
      f();
    } catch {
      /* Inline error also remains available to NumberField. */
    }
  };
  const edit = (id: string, patch: Partial<Opening>) =>
    change(
      (config.openings ?? []).map((o) =>
        o.id === id ? { ...o, ...patch } : o,
      ),
    );
  return (
    <details className="architecture-panel">
      <summary>
        {uiText("Puertas y ventanas")}{" "}
        <small>
          {config.openings?.length ?? 0} {uiText("huecos")}
        </small>
      </summary>
      <label>
        {uiText("Tramo de pared")}
        <select value={edge.id} onChange={(e) => setWall(e.target.value)}>
          {edges.map((e, i) => (
            <option key={e.id} value={e.id}>
              {names[e.side]} {uiText("· tramo")} {i + 1} ·{" "}
              {e.length.toFixed(2)} m
            </option>
          ))}
        </select>
      </label>
      <label>
        {uiText("Tipo de hueco")}
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as Opening["kind"])}
        >
          <option value="door">{uiText("Puerta")}</option>
          <option value="window">{uiText("Ventana")}</option>
          <option value="passage">{uiText("Paso sin marco")}</option>
        </select>
      </label>
      <button
        onClick={() =>
          act(() => {
            const width = Math.min(
              kind === "window" ? 1.4 : 1,
              edge.length - 0.16,
            );
            change([
              ...(config.openings ?? []),
              {
                id: crypto.randomUUID(),
                wall: edge.id,
                kind,
                width,
                offset: (edge.length - width) / 2,
                height:
                  kind === "window" ? 1.2 : Math.min(2.1, config.height - 0.1),
                sill:
                  kind === "window" ? Math.min(0.9, config.height - 1.3) : 0,
                frame: kind !== "passage",
                glass: kind === "window",
              },
            ]);
          })
        }
      >
        {uiText("+ Añadir hueco")}
      </button>
      {(config.openings ?? []).map((o, i) => (
        <details key={o.id} className="opening-item">
          <summary>
            {o.kind === "window"
              ? uiText("Ventana")
              : o.kind === "door"
                ? uiText("Puerta")
                : uiText("Paso")}{" "}
            {i + 1} · {names[edgeForOpening(edges, o)!.side]}
          </summary>
          <div className="double">
            {(["offset", "width", "height", "sill"] as const).map((k, j) => (
              <NumberField
                key={k}
                label={
                  [
                    uiText("Distancia al inicio"),
                    uiText("Ancho del hueco"),
                    uiText("Alto del hueco"),
                    uiText("Antepecho"),
                  ][j]
                }
                unit="m"
                value={o[k]}
                disabled={k === "sill" && o.kind !== "window"}
                onChange={(v) => edit(o.id, { [k]: v })}
              />
            ))}
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={o.frame}
              onChange={(e) =>
                act(() => edit(o.id, { frame: e.target.checked }))
              }
            />
            {uiText("Marco")}
          </label>
          {o.kind === "door" && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={o.leaf?.enabled ?? false}
                  onChange={(e) =>
                    act(() =>
                      edit(o.id, {
                        leaf: {
                          angle: 0,
                          hinge: "start",
                          color: "#c8b99e",
                          ...o.leaf,
                          enabled: e.target.checked,
                        },
                      }),
                    )
                  }
                />
                {uiText("Añadir hoja abatible")}
              </label>
              {o.leaf?.enabled && (
                <>
                  <NumberField
                    label={uiText("Apertura de la puerta")}
                    unit="°"
                    value={o.leaf.angle}
                    onChange={(angle) =>
                      edit(o.id, { leaf: { ...o.leaf!, angle } })
                    }
                  />
                  <label>
                    {uiText("Bisagra")}
                    <select
                      value={o.leaf.hinge}
                      onChange={(e) =>
                        act(() =>
                          edit(o.id, {
                            leaf: {
                              ...o.leaf!,
                              hinge: e.target.value as "start" | "end",
                            },
                          }),
                        )
                      }
                    >
                      <option value="start">
                        {uiText("Al inicio del tramo")}
                      </option>
                      <option value="end">
                        {uiText("Al final del tramo")}
                      </option>
                    </select>
                  </label>
                  <label>
                    {uiText("Acabado de hoja")}
                    <input
                      type="color"
                      value={o.leaf.color}
                      onChange={(e) =>
                        act(() =>
                          edit(o.id, {
                            leaf: { ...o.leaf!, color: e.target.value },
                          }),
                        )
                      }
                    />
                  </label>
                  <p className="field-help">
                    {uiText(
                      "Durante el recorrido, pulsa la hoja para abrir o cerrar.",
                    )}
                  </p>
                </>
              )}
            </>
          )}
          {o.kind === "window" && (
            <label className="check">
              <input
                type="checkbox"
                checked={o.glass}
                onChange={(e) =>
                  act(() => edit(o.id, { glass: e.target.checked }))
                }
              />
              {uiText("Vidrio")}
            </label>
          )}
          <button
            onClick={() =>
              act(() =>
                change((config.openings ?? []).filter((v) => v.id !== o.id)),
              )
            }
          >
            {uiText("Eliminar hueco")}
          </button>
        </details>
      ))}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </details>
  );
}
