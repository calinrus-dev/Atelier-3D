import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import { Matrix4 } from "three";
import type { Project, SceneNode } from "../../../packages/document";
import {
  assignLevel,
  ensureLevels,
  projectLevels,
} from "../../../packages/document/levels";
import { validateRoomPosition } from "../../../packages/scene-core/apartment";
import { NumberField } from "./Fields";
export function LevelPanel({
  doc,
  room,
  commit,
  select,
}: {
  doc: Project;
  room?: SceneNode;
  commit: (f: (d: Project) => void) => void;
  select: (id: string) => void;
}) {
  const [name, setName] = useState("Planta superior"),
    [elevation, setElevation] = useState(3),
    [error, setError] = useState("");
  const levels = projectLevels(doc),
    current = levels.find(
      (l) => room && Math.abs(l.elevation - room.matrix[13]) < 0.001,
    );
  const action = (fn: () => void) => {
    try {
      fn();
      setError("");
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <details className="architecture-panel">
      <summary>
        {uiText("Plantas y escaleras")}{" "}
        <small>
          {levels.length} {uiText("plantas")}
        </small>
      </summary>
      {room && (
        <label>
          {uiText("Planta de esta estancia")}
          <select
            value={current?.id ?? ""}
            onChange={(e) =>
              action(() =>
                commit((d) => {
                  assignLevel(d, [room.id], e.target.value);
                  validateRoomPosition(
                    d,
                    d.nodes.find((n) => n.id === room.id)!,
                  );
                }),
              )
            }
          >
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} · {l.elevation.toFixed(2)} m
              </option>
            ))}
          </select>
        </label>
      )}
      {levels.map((level) => (
        <div className="level-row" key={level.id}>
          <input
            aria-label={uiText("Nombre de planta {0}", [level.name])}
            defaultValue={level.name}
            maxLength={100}
            onBlur={(e) => {
              const name = e.target.value.trim();
              if (name && name !== level.name)
                action(() =>
                  commit((d) => {
                    ensureLevels(d);
                    d.levels!.find((l) => l.id === level.id)!.name = name;
                  }),
                );
            }}
          />
          <span>{level.elevation.toFixed(2)} m</span>
          <button
            aria-label={uiText("Eliminar planta {0}", [level.name])}
            disabled={
              levels.length === 1 ||
              doc.nodes.some(
                (n) =>
                  n.roomConfig &&
                  Math.abs(n.matrix[13] - level.elevation) < 0.001,
              )
            }
            onClick={() =>
              action(() =>
                commit((d) => {
                  ensureLevels(d);
                  d.levels = d.levels!.filter((l) => l.id !== level.id);
                }),
              )
            }
          >
            ×
          </button>
        </div>
      ))}
      <label>
        {uiText("Nombre de nueva planta")}
        <input
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <NumberField
        label={uiText("Cota de suelo")}
        unit="m"
        value={elevation}
        onChange={(n) => {
          if (n < -100 || n > 300) throw Error(uiText("Cota fuera de rango"));
          setElevation(n);
        }}
      />
      <button
        disabled={!name.trim() || levels.length >= 32}
        onClick={() =>
          action(() =>
            commit((d) => {
              ensureLevels(d);
              if (
                d.levels!.some((l) => Math.abs(l.elevation - elevation) < 0.001)
              )
                throw Error(uiText("Ya existe una planta en esa cota."));
              d.levels!.push({
                id: crypto.randomUUID(),
                name: name.trim(),
                elevation,
              });
            }),
          )
        }
      >
        {uiText("+ Crear planta")}
      </button>
      {room?.roomConfig && (
        <button
          onClick={() =>
            action(() => {
              let id = "";
              commit((d) => {
                const source = d.nodes.find(
                  (n) => n.parentId === room.id && n.surfaceRole === "north",
                );
                if (!source)
                  throw Error(
                    uiText(
                      "Crea una estancia parametrizada para añadir la escalera.",
                    ),
                  );
                id = crypto.randomUUID();
                d.nodes.push({
                  id,
                  parentId: room.id,
                  name: uiText("Escalera"),
                  asset: source.asset,
                  path: source.path,
                  matrix: new Matrix4().makeTranslation(0, 0, -1.9).toArray(),
                  visible: true,
                  published: true,
                  locked: false,
                  materials: {
                    0: {
                      surface: "oak",
                      color: "#b79c78",
                      roughness: 0.75,
                      tileSize: 1,
                    },
                  },
                  surfaceRole: "stairs",
                  stairs: { width: 1.1, height: 3, depth: 3.8, steps: 18 },
                });
              });
              select(id);
            })
          }
        >
          {uiText("+ Añadir escalera recta")}
        </button>
      )}
      <p className="field-help">
        {uiText(
          "Abre un hueco en el techo de abajo y en el suelo de arriba para dejar altura libre sobre la escalera.",
        )}
      </p>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
