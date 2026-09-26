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
        Puertas y ventanas <small>{config.openings?.length ?? 0} huecos</small>
      </summary>
      <label>
        Tramo de pared
        <select value={edge.id} onChange={(e) => setWall(e.target.value)}>
          {edges.map((e, i) => (
            <option key={e.id} value={e.id}>
              {names[e.side]} · tramo {i + 1} · {e.length.toFixed(2)} m
            </option>
          ))}
        </select>
      </label>
      <label>
        Tipo de hueco
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as Opening["kind"])}
        >
          <option value="door">Puerta</option>
          <option value="window">Ventana</option>
          <option value="passage">Paso sin marco</option>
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
        + Añadir hueco
      </button>
      {(config.openings ?? []).map((o, i) => (
        <details key={o.id} className="opening-item">
          <summary>
            {o.kind === "window"
              ? "Ventana"
              : o.kind === "door"
                ? "Puerta"
                : "Paso"}{" "}
            {i + 1} · {names[edgeForOpening(edges, o)!.side]}
          </summary>
          <div className="double">
            {(["offset", "width", "height", "sill"] as const).map((k, j) => (
              <NumberField
                key={k}
                label={
                  [
                    "Distancia al inicio",
                    "Ancho del hueco",
                    "Alto del hueco",
                    "Antepecho",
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
            Marco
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
                Añadir hoja abatible
              </label>
              {o.leaf?.enabled && (
                <>
                  <NumberField
                    label="Apertura de la puerta"
                    unit="°"
                    value={o.leaf.angle}
                    onChange={(angle) =>
                      edit(o.id, { leaf: { ...o.leaf!, angle } })
                    }
                  />
                  <label>
                    Bisagra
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
                      <option value="start">Al inicio del tramo</option>
                      <option value="end">Al final del tramo</option>
                    </select>
                  </label>
                  <label>
                    Acabado de hoja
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
                    Durante el recorrido, pulsa la hoja para abrir o cerrar.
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
              Vidrio
            </label>
          )}
          <button
            onClick={() =>
              act(() =>
                change((config.openings ?? []).filter((v) => v.id !== o.id)),
              )
            }
          >
            Eliminar hueco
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
