import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import type { Project, SceneNode } from "../../../packages/document";
import { defaultRoom } from "../../../packages/document";
import {
  roomArea,
  roomCells,
  type Side,
} from "../../../packages/document/spatial";
import {
  adjacentMatrix,
  connectRooms,
  mergeRooms,
  validateRoomPosition,
} from "../../../packages/scene-core/apartment";
import { roomNodes } from "./templates";
import { NumberField } from "./Fields";

export function ApartmentControls({
  doc,
  room,
  selection,
  commit,
  onSelect,
}: {
  doc: Project;
  room: SceneNode;
  selection: string[];
  commit: (edit: (d: Project) => void) => void;
  onSelect: (id: string) => void;
}) {
  const [side, setSide] = useState<Side>("east"),
    [width, setWidth] = useState(3),
    [depth, setDepth] = useState(4),
    [target, setTarget] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<{
    base: string;
    doc: Project;
    id: string;
    count: number;
  } | null>(null);
  const rooms = doc.nodes.filter((n) => n.roomConfig),
    others = rooms.filter((n) => n.id !== room.id),
    targetId = others.some((n) => n.id === target) ? target : others[0]?.id;
  const action = (fn: () => void) => {
    try {
      fn();
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const add = async () => {
    setBusy(true);
    try {
      const config = {
        ...defaultRoom,
        width,
        depth,
        height: room.roomConfig!.height,
        thickness: room.roomConfig!.thickness,
      };
      const matrix = adjacentMatrix(room, config, side),
        part = await roomNodes(config);
      const root = part.nodes.find((n) => n.id === part.rootId)!;
      root.name = `Estancia ${rooms.length + 1}`;
      root.matrix = matrix;
      commit((d) => {
        validateRoomPosition(d, root);
        d.nodes.push(...part.nodes);
        Object.assign(d.resources, part.resources);
      });
      onSelect(root.id);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const floorRooms = rooms.filter(
    (r) => Math.abs(r.matrix[13] - room.matrix[13]) < 0.001,
  );
  const cells = floorRooms.flatMap((r) =>
    roomCells(r.roomConfig!).map((c) => ({
      ...c,
      x: c.x + r.matrix[12],
      z: c.z + r.matrix[14],
      room: r,
    })),
  );
  const minX = Math.min(...cells.map((c) => c.x)),
    minZ = Math.min(...cells.map((c) => c.z)),
    spanX = Math.max(...cells.map((c) => c.x + c.width)) - minX,
    spanZ = Math.max(...cells.map((c) => c.z + c.depth)) - minZ,
    scale = Math.min(260 / Math.max(1, spanX), 130 / Math.max(1, spanZ));
  const combineIds = selection.filter((id) => rooms.some((r) => r.id === id));
  return (
    <details className="architecture-panel" open>
      <summary>
        {uiText("Piso y conexiones")}{" "}
        <small>
          {rooms.length} {uiText("estancias")}
        </small>
      </summary>
      <svg
        className="apartment-plan"
        viewBox="0 0 280 150"
        aria-label={uiText("Distribución del piso")}
      >
        {cells.map((c, i) => (
          <rect
            key={i}
            x={10 + (c.x - minX) * scale}
            y={10 + (c.z - minZ) * scale}
            width={c.width * scale}
            height={c.depth * scale}
            fill={c.room.id === room.id ? "var(--selected)" : "var(--raised)"}
            stroke="var(--accent)"
            onClick={() => onSelect(c.room.id)}
          >
            <title>{c.room.name}</title>
          </rect>
        ))}
        {floorRooms.map((r) => {
          const c = roomCells(r.roomConfig!)[0];
          return (
            <text
              key={r.id}
              x={10 + (c.x + c.width / 2 + r.matrix[12] - minX) * scale}
              y={12 + (c.z + c.depth / 2 + r.matrix[14] - minZ) * scale}
              textAnchor="middle"
              fill="currentColor"
              fontSize="8"
              pointerEvents="none"
            >
              {r.name.slice(0, 22)}
            </text>
          );
        })}
      </svg>
      <p className="field-help">
        {uiText(
          "Las estancias se recorren sin combinarlas. Conecta una puerta; combina solo para retirar la separación.",
        )}
      </p>
      <div className="double">
        <NumberField
          label={uiText("Ancho nueva estancia")}
          unit="m"
          value={width}
          onChange={(v) => {
            if (v < 1 || v > 30) throw Error();
            setWidth(v);
          }}
        />
        <NumberField
          label={uiText("Fondo nueva estancia")}
          unit="m"
          value={depth}
          onChange={(v) => {
            if (v < 1 || v > 30) throw Error();
            setDepth(v);
          }}
        />
      </div>
      <label>
        {uiText("Añadir junto a esta estancia")}
        <select value={side} onChange={(e) => setSide(e.target.value as Side)}>
          {(["east", "west", "north", "south"] as const).map((s, i) => (
            <option key={s} value={s}>
              {
                [
                  uiText("Derecha · este"),
                  uiText("Izquierda · oeste"),
                  uiText("Arriba · norte"),
                  uiText("Abajo · sur"),
                ][i]
              }
            </option>
          ))}
        </select>
      </label>
      <button disabled={busy} onClick={() => void add()}>
        {busy ? "Creando…" : uiText("+ Añadir estancia contigua")}
      </button>
      {others.length > 0 && (
        <>
          <label>
            {uiText("Conectar con")}
            <select
              value={targetId}
              onChange={(e) => setTarget(e.target.value)}
            >
              {others.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <div className="inspector-actions">
            <button
              onClick={() =>
                action(() => commit((d) => connectRooms(d, room.id, targetId!)))
              }
            >
              {uiText("Abrir puerta común")}
            </button>
            <button
              onClick={() =>
                action(() => {
                  const next = structuredClone(doc),
                    ids =
                      combineIds.length >= 2
                        ? combineIds
                        : [room.id, targetId!],
                    id = mergeRooms(next, ids);
                  setProposal({
                    base: JSON.stringify(doc),
                    doc: next,
                    id,
                    count: ids.length,
                  });
                })
              }
            >
              {uiText("Combinar")}{" "}
              {combineIds.length >= 2
                ? uiText("{0} estancias", [combineIds.length])
                : "ambas"}
            </button>
          </div>
        </>
      )}
      <small>
        {roomArea(room.roomConfig!).toFixed(2)} {uiText("m² · cota")}{" "}
        {room.matrix[13].toFixed(2)} {uiText("m · Ctrl+Z deshace")}
      </small>
      {proposal && (
        <div className="operation-preview">
          <strong>
            {uiText("Combinar")} {proposal.count} {uiText("estancias")}
          </strong>
          <p>
            {uiText(
              "Se retirarán las separaciones interiores. El resultado tendrá",
            )}{" "}
            {roomArea(
              proposal.doc.nodes.find((n) => n.id === proposal.id)!.roomConfig!,
            ).toFixed(2)}{" "}
            {uiText("m². Muebles, luces y huecos exteriores se conservan.")}
          </p>
          <div className="row">
            <button onClick={() => setProposal(null)}>
              {uiText("Cancelar")}
            </button>
            <button
              className="primary"
              onClick={() =>
                action(() => {
                  commit((d) => {
                    if (JSON.stringify(d) !== proposal.base)
                      throw Error(
                        uiText(
                          "El proyecto cambió; vuelve a revisar la combinación.",
                        ),
                      );
                    Object.assign(d, proposal.doc);
                  });
                  onSelect(proposal.id);
                  setProposal(null);
                })
              }
            >
              {uiText("Aplicar combinación")}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </details>
  );
}
