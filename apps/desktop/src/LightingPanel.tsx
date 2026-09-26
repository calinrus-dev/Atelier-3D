import { EnvironmentTexturePanel } from "./EnvironmentTexturePanel";
import { useState } from "react";
import {
  defaultLighting,
  type Project,
  type SceneNode,
} from "../../../packages/document";
import {
  environments,
  environmentAtHour,
  type Environment,
  type SceneLight,
} from "../../../packages/document/environment";
import { NumberField } from "./Fields";
export function LightingPanel({
  doc,
  room,
  commit,
}: {
  doc: Project;
  room?: SceneNode;
  commit: (edit: (d: Project) => void) => void;
}) {
  const [current, setCurrent] = useState("");
  const env = doc.lighting?.environment ?? environments.studio,
    lights = (doc.lights ?? []).filter((l) => l.roomId === (room?.id ?? null)),
    selected = lights.find((l) => l.id === current) ?? lights[0];
  const environment = (patch: Partial<Environment>) =>
    commit((d) => {
      d.lighting = {
        ...(d.lighting ?? defaultLighting),
        environment: { ...env, ...patch },
      };
    });
  const edit = (patch: Partial<SceneLight>) =>
    commit((d) => {
      const light = d.lights?.find((l) => l.id === selected?.id);
      if (light) Object.assign(light, patch);
    });
  const add = (kind: SceneLight["kind"]) => {
    const id = crypto.randomUUID();
    commit((d) => {
      if (!d.lighting?.environment)
        d.lighting = {
          ...(d.lighting ?? defaultLighting),
          environment: environments.studio,
        };
      d.lights ??= [];
      d.lights.push({
        id,
        name: `${kind === "area" ? "Panel" : kind === "point" ? "Luz" : "Foco"} ${lights.length + 1}`,
        roomId: room?.id ?? null,
        kind,
        width: 1,
        height: 1,
        position: [0, (room?.roomConfig?.height ?? 2.7) - 0.25, 0],
        target: [0, 0, 0],
        kelvin: 3000,
        lumens: 900,
        range: 12,
        angle: 45,
        enabled: true,
        shadow: true,
      });
    });
    setCurrent(id);
  };
  return (
    <details className="architecture-panel">
      <summary>
        Iluminación <small>{lights.length} luces</small>
      </summary>
      <EnvironmentTexturePanel doc={doc} commit={commit} />
      <label>
        Ambiente
        <select
          value={env.preset}
          onChange={(e) =>
            environment(environments[e.target.value as Environment["preset"]])
          }
        >
          <option value="studio">Estudio</option>
          <option value="day">Día</option>
          <option value="evening">Tarde</option>
          <option value="night">Noche</option>
        </select>
      </label>
      <label>
        Hora visual · {env.hour ?? 12}:00
        <input
          type="range"
          min="0"
          max="24"
          step=".25"
          aria-label="Hora visual"
          value={env.hour ?? 12}
          onChange={(e) =>
            environment(environmentAtHour(Number(e.target.value)))
          }
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={env.sky ?? false}
          onChange={(e) => environment({ sky: e.target.checked })}
        />
        Fondo de cielo según la luz
      </label>
      <div className="double">
        {(
          [
            "sunIntensity",
            "sunAzimuth",
            "sunElevation",
            "sunKelvin",
            "ambient",
            "reflections",
          ] as const
        ).map((k, i) => (
          <NumberField
            key={k}
            label={
              [
                "Intensidad del sol",
                "Orientación del sol",
                "Elevación del sol",
                "Temperatura del sol",
                "Luz ambiente",
                "Reflejos",
              ][i]
            }
            unit={["", "°", "°", "K", "", ""][i]}
            value={env[k]}
            onChange={(v) => environment({ [k]: v })}
          />
        ))}
      </div>
      <p className="field-help">
        Sol y ambiente afectan a todo el piso. Las luminarias pertenecen a{" "}
        {room?.name ?? "la escena"}.
      </p>
      <div className="inspector-actions">
        <button
          disabled={(doc.lights?.length ?? 0) >= 32}
          onClick={() => add("point")}
        >
          + Luz puntual
        </button>
        <button
          disabled={(doc.lights?.length ?? 0) >= 32}
          onClick={() => add("spot")}
        >
          + Foco
        </button>
        <button
          disabled={(doc.lights?.length ?? 0) >= 32}
          onClick={() => add("area")}
        >
          + Panel de luz
        </button>
      </div>
      {selected && (
        <>
          <label>
            Luminaria
            <select
              value={selected.id}
              onChange={(e) => setCurrent(e.target.value)}
            >
              {lights.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nombre de luminaria
            <input
              key={selected.id}
              defaultValue={selected.name}
              maxLength={100}
              onBlur={(e) => {
                if (e.target.value.trim())
                  edit({ name: e.target.value.trim() });
              }}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={selected.enabled}
              onChange={(e) => edit({ enabled: e.target.checked })}
            />
            Encendida
          </label>
          <div className="double">
            {(["lumens", "kelvin", "range"] as const).map((k, i) => (
              <NumberField
                key={k}
                label={["Flujo luminoso", "Temperatura", "Alcance"][i]}
                unit={["lm", "K", "m"][i]}
                value={selected[k]}
                onChange={(v) => edit({ [k]: v })}
              />
            ))}
          </div>
          <div className="triple">
            {["X", "Altura", "Z"].map((label, i) => (
              <NumberField
                key={label}
                label={`Luz · ${label}`}
                unit="m"
                value={selected.position[i]}
                onChange={(v) => {
                  const position = [
                    ...selected.position,
                  ] as SceneLight["position"];
                  position[i] = v;
                  edit({ position });
                }}
              />
            ))}
          </div>
          {selected.kind !== "point" && (
            <>
              {selected.kind === "spot" && (
                <NumberField
                  label="Apertura del foco"
                  unit="°"
                  value={selected.angle}
                  onChange={(v) => edit({ angle: v })}
                />
              )}
              {selected.kind === "area" && (
                <div className="double">
                  <NumberField
                    label="Ancho del panel"
                    unit="m"
                    min={0.05}
                    max={30}
                    value={selected.width ?? 1}
                    onChange={(width) => edit({ width })}
                  />
                  <NumberField
                    label="Alto del panel"
                    unit="m"
                    min={0.05}
                    max={30}
                    value={selected.height ?? 1}
                    onChange={(height) => edit({ height })}
                  />
                </div>
              )}
              <div className="triple">
                {["X", "Y", "Z"].map((label, i) => (
                  <NumberField
                    key={label}
                    label={`Apuntar · ${label}`}
                    unit="m"
                    value={selected.target[i]}
                    onChange={(v) => {
                      const target = [
                        ...selected.target,
                      ] as SceneLight["target"];
                      target[i] = v;
                      edit({ target });
                    }}
                  />
                ))}
              </div>
            </>
          )}
          <label className="check">
            <input
              type="checkbox"
              disabled={selected.kind === "area"}
              checked={selected.kind !== "area" && selected.shadow}
              onChange={(e) => edit({ shadow: e.target.checked })}
            />
            Solicitar sombra
          </label>
          <small>
            {selected.kind === "area"
              ? "El panel produce sombras en la foto HD y luz indirecta calculada. La vista en tiempo real muestra su iluminación sin sombra."
              : "Hasta 8 luminarias con sombra simultánea, además del sol. Los focos necesitan menos memoria que las luces puntuales."}
          </small>
          <button
            onClick={() =>
              commit((d) => {
                d.lights = d.lights?.filter((l) => l.id !== selected.id);
              })
            }
          >
            Eliminar luminaria
          </button>
        </>
      )}
    </details>
  );
}
