import { t as uiText } from "../../../packages/i18n";
import { useMemo, useState } from "react";
import type { Object3D } from "three";
import type { Project, SceneNode } from "../../../packages/document";
import { roomCells, roomArea } from "../../../packages/document/spatial";
import { divideRoom } from "../../../packages/scene-core/divide-room";
import { NumberField } from "./Fields";
export function DivideRoomPanel({
  doc,
  room,
  map,
  commit,
  onSelect,
}: {
  doc: Project;
  room: SceneNode;
  map?: Map<string, Object3D>;
  commit: (f: (d: Project) => void) => void;
  onSelect: (id: string) => void;
}) {
  const [axis, setAxis] = useState<"x" | "z">("x"),
    [position, setPosition] = useState(0),
    [error, setError] = useState("");
  const preview = useMemo(() => {
    try {
      return {
        result: divideRoom(doc, room.id, axis, position, map),
        error: "",
      };
    } catch (e) {
      return { result: null, error: String(e).replace(/^Error: /, "") };
    }
  }, [doc, room.id, axis, position, map]);
  const cells = roomCells(room.roomConfig!),
    minX = Math.min(...cells.map((c) => c.x)),
    minZ = Math.min(...cells.map((c) => c.z)),
    width = room.roomConfig!.width,
    depth = room.roomConfig!.depth,
    scale = Math.min(250 / width, 145 / depth);
  return (
    <details className="architecture-panel">
      <summary>{uiText("Dividir estancia")}</summary>
      <p className="field-help">
        {uiText(
          "Elige la dirección y pulsa en la planta para situar el tabique. El contenido se asigna según su posición.",
        )}
      </p>
      <label>
        {uiText("Dirección")}
        <select
          value={axis}
          onChange={(e) => setAxis(e.target.value as "x" | "z")}
        >
          <option value="x">{uiText("Norte–sur")}</option>
          <option value="z">{uiText("Este–oeste")}</option>
        </select>
      </label>
      <svg
        className="apartment-plan"
        viewBox="0 0 280 165"
        role="img"
        aria-label={uiText("Previsualización del tabique")}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect(),
            v =
              axis === "x"
                ? ((e.clientX - r.left) / r.width) * 280
                : ((e.clientY - r.top) / r.height) * 165;
          setPosition(
            Math.round(
              ((v - 10) / scale + (axis === "x" ? minX : minZ)) * 100,
            ) / 100,
          );
        }}
      >
        {cells.map((c, i) => (
          <rect
            key={i}
            x={10 + (c.x - minX) * scale}
            y={10 + (c.z - minZ) * scale}
            width={c.width * scale}
            height={c.depth * scale}
            fill="var(--selected)"
            stroke="var(--border)"
          />
        ))}
        <line
          x1={axis === "x" ? 10 + (position - minX) * scale : 10}
          x2={
            axis === "x" ? 10 + (position - minX) * scale : 10 + width * scale
          }
          y1={axis === "z" ? 10 + (position - minZ) * scale : 10}
          y2={
            axis === "z" ? 10 + (position - minZ) * scale : 10 + depth * scale
          }
          stroke={preview.result ? "var(--accent)" : "#b64c43"}
          strokeWidth={Math.max(3, room.roomConfig!.thickness * scale)}
        />
      </svg>
      <NumberField
        label={uiText("Posición {0}", [axis.toUpperCase()])}
        unit="m desde el origen"
        value={position}
        onChange={setPosition}
      />
      {preview.result ? (
        <p className="field-help">
          {uiText("Dos estancias de")}{" "}
          {roomArea(
            preview.result.doc.nodes.find((n) => n.id === room.id)!.roomConfig!,
          ).toFixed(2)}{" "}
          y{" "}
          {roomArea(
            preview.result.doc.nodes.find(
              (n) => n.id === preview.result!.roomId,
            )!.roomConfig!,
          ).toFixed(2)}{" "}
          {uiText("m² · tabique de")}{" "}
          {(room.roomConfig!.thickness * 100).toFixed(0)} {uiText("cm.")}
        </p>
      ) : (
        <p className="field-help" role="status">
          {preview.error}
        </p>
      )}
      <button
        disabled={!preview.result}
        onClick={() => {
          try {
            const proposal = preview.result!;
            commit((d) => {
              if (JSON.stringify(d) !== JSON.stringify(doc))
                throw Error(
                  uiText("La escena ha cambiado; revisa el tabique."),
                );
              Object.assign(d, proposal.doc);
            });
            onSelect(proposal.roomId);
            setError("");
          } catch (e) {
            setError(String(e));
          }
        }}
      >
        {uiText("Dividir con este tabique")}
      </button>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
