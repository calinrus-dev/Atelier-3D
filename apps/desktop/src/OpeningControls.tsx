import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import type { RoomConfig } from "../../../packages/document";
import {
  roomTiles,
  edgeForOpening,
  type Opening,
} from "../../../packages/document/spatial";
import type { WallOpeningEdit } from "../../../packages/scene-core/wall-openings";
import { NumberField } from "./Fields";
const names = { north: "Norte", south: "Sur", east: "Este", west: "Oeste" };
export function OpeningControls({
  config,
  onEdit,
}: {
  config: RoomConfig;
  onEdit: (edit: WallOpeningEdit) => void;
}) {
  const edges = roomTiles(config).edges;
  const [wall, setWall] = useState(""),
    [kind, setKind] = useState<Opening["kind"]>("door"),
    [automatic, setAutomatic] = useState(true),
    [distance, setDistance] = useState(0.5),
    [error, setError] = useState("");
  const edge = edges.find((e) => e.id === wall) ?? edges[0];
  const change = (operation: WallOpeningEdit) => {
    try {
      onEdit(operation);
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
  const edit = (
    id: string,
    patch: Partial<Omit<Opening, "id" | "link" | "owner">>,
  ) => change({ action: "update", id, ...patch });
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
              {uiText(names[e.side])} {uiText("· tramo")} {i + 1} ·{" "}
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
      <label className="check">
        <input
          type="checkbox"
          checked={automatic}
          onChange={(e) => setAutomatic(e.target.checked)}
        />
        {uiText("Buscar espacio libre")}
      </label>
      {!automatic && (
        <NumberField
          label={uiText("Distancia al inicio")}
          unit="m"
          value={distance}
          onChange={setDistance}
        />
      )}
      <button
        onClick={() =>
          act(() =>
            change({
              action: "insert",
              wall: edge.id,
              kind,
              offset: automatic ? undefined : distance,
            }),
          )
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
            {i + 1} · {uiText(names[edgeForOpening(edges, o)!.side])} ·{" "}
            {o.width.toFixed(2)} × {o.height.toFixed(2)} m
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
            <NumberField
              label={uiText("Distancia al final")}
              unit="m"
              value={edgeForOpening(edges, o)!.length - o.offset - o.width}
              onChange={(v) =>
                edit(o.id, {
                  offset: edgeForOpening(edges, o)!.length - o.width - v,
                })
              }
            />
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
            onClick={() => act(() => change({ action: "remove", id: o.id }))}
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
