import { t as uiText } from "../../../packages/i18n";
import { EnvironmentTexturePanel } from "./EnvironmentTexturePanel";
import { SolarStudyPanel } from "./SolarStudyPanel";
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
        name: uiText("{0} {1}", [
          kind === "area" ? "Panel" : kind === "point" ? "Luz" : "Foco",
          lights.length + 1,
        ]),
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
        {uiText("Iluminación")}{" "}
        <small>
          {lights.length} {uiText("luces")}
        </small>
      </summary>
      <EnvironmentTexturePanel doc={doc} commit={commit} />
      <SolarStudyPanel study={doc.lighting?.solarStudy} commit={commit} />
      <label>
        {uiText("Ambiente")}
        <select
          disabled={!!doc.lighting?.solarStudy}
          value={env.preset}
          onChange={(e) =>
            environment(environments[e.target.value as Environment["preset"]])
          }
        >
          <option value="studio">{uiText("Estudio")}</option>
          <option value="day">{uiText("Día")}</option>
          <option value="evening">{uiText("Tarde")}</option>
          <option value="night">{uiText("Noche")}</option>
        </select>
      </label>
      <label>
        {uiText("Hora visual ·")} {env.hour ?? 12}:00
        <input
          type="range"
          min="0"
          max="24"
          step=".25"
          aria-label={uiText("Hora visual")}
          disabled={!!doc.lighting?.solarStudy}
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
        {uiText("Fondo de cielo según la luz")}
      </label>
      <label>
        {uiText("Contexto exterior")}
        <select
          value={env.exteriorContext ?? "none"}
          onChange={(e) =>
            environment({
              exteriorContext: e.target.value as Environment["exteriorContext"],
            })
          }
        >
          <option value="none">{uiText("Ninguno")}</option>
          <option value="courtyard">{uiText("Patio")}</option>
          <option value="garden">{uiText("Jardín")}</option>
          <option value="urban">{uiText("Urbano")}</option>
        </select>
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
            disabled={
              !!doc.lighting?.solarStudy &&
              (k === "sunAzimuth" ||
                k === "sunElevation" ||
                k === "sunIntensity")
            }
            label={
              [
                uiText("Intensidad del sol"),
                uiText("Orientación del sol"),
                uiText("Elevación del sol"),
                uiText("Temperatura del sol"),
                uiText("Luz ambiente"),
                uiText("Reflejos"),
              ][i]
            }
            unit={["", "°", "°", "K", "", ""][i]}
            value={env[k]}
            onChange={(v) => environment({ [k]: v })}
          />
        ))}
      </div>
      <p className="field-help">
        {uiText(
          "Sol y ambiente afectan a todo el piso. Las luminarias pertenecen a",
        )}{" "}
        {room?.name ?? uiText("la escena")}.
      </p>
      <div className="inspector-actions">
        <button
          disabled={(doc.lights?.length ?? 0) >= 32}
          onClick={() => add("point")}
        >
          {uiText("+ Luz puntual")}
        </button>
        <button
          disabled={(doc.lights?.length ?? 0) >= 32}
          onClick={() => add("spot")}
        >
          {uiText("+ Foco")}
        </button>
        <button
          disabled={(doc.lights?.length ?? 0) >= 32}
          onClick={() => add("area")}
        >
          {uiText("+ Panel de luz")}
        </button>
      </div>
      {selected && (
        <>
          <label>
            {uiText("Luminaria")}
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
            {uiText("Nombre de luminaria")}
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
            {uiText("Encendida")}
          </label>
          <div className="double">
            {(["lumens", "kelvin", "range"] as const).map((k, i) => (
              <NumberField
                key={k}
                label={
                  [
                    uiText("Flujo luminoso"),
                    uiText("Temperatura"),
                    uiText("Alcance"),
                  ][i]
                }
                unit={["lm", "K", "m"][i]}
                value={selected[k]}
                onChange={(v) => edit({ [k]: v })}
              />
            ))}
          </div>
          <div className="triple">
            {["X", uiText("Altura"), "Z"].map((label, i) => (
              <NumberField
                key={label}
                label={uiText("Luz · {0}", [label])}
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
                  label={uiText("Apertura del foco")}
                  unit="°"
                  value={selected.angle}
                  onChange={(v) => edit({ angle: v })}
                />
              )}
              {selected.kind === "area" && (
                <div className="double">
                  <NumberField
                    label={uiText("Ancho del panel")}
                    unit="m"
                    min={0.05}
                    max={30}
                    value={selected.width ?? 1}
                    onChange={(width) => edit({ width })}
                  />
                  <NumberField
                    label={uiText("Alto del panel")}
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
                    label={uiText("Apuntar · {0}", [label])}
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
            {uiText("Solicitar sombra")}
          </label>
          <small>
            {selected.kind === "area"
              ? uiText(
                  "El panel produce sombras en la foto HD y luz indirecta calculada. La vista en tiempo real muestra su iluminación sin sombra.",
                )
              : uiText(
                  "Hasta 8 luminarias con sombra simultánea, además del sol. Los focos necesitan menos memoria que las luces puntuales.",
                )}
          </small>
          <button
            onClick={() =>
              commit((d) => {
                d.lights = d.lights?.filter((l) => l.id !== selected.id);
              })
            }
          >
            {uiText("Eliminar luminaria")}
          </button>
        </>
      )}
    </details>
  );
}
