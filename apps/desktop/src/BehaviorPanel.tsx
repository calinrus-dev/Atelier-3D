import { t as uiText } from "../../../packages/i18n";
import type { Project, SceneNode } from "../../../packages/document";
import {
  defaultBehavior,
  type Behavior,
} from "../../../packages/document/behavior";
import { NumberField } from "./Fields";
export function BehaviorPanel({
  node,
  doc,
  commit,
}: {
  node: SceneNode;
  doc: Project;
  commit: (edit: (d: Project) => void) => void;
}) {
  const b = node.behavior;
  const change = (patch: Partial<Behavior>) =>
    commit((d) => {
      const n = d.nodes.find((n) => n.id === node.id)!;
      n.behavior = { ...(n.behavior ?? defaultBehavior), ...patch };
    });
  return (
    <details className="model-metadata">
      <summary>{uiText("Interacción y movimiento")}</summary>
      <label>
        {uiText("Comportamiento")}
        <select
          value={b?.kind ?? "none"}
          onChange={(e) => {
            if (e.target.value === "none")
              commit((d) => {
                delete d.nodes.find((n) => n.id === node.id)!.behavior;
              });
            else
              change({
                kind: e.target.value as Behavior["kind"],
                amount:
                  e.target.value === "slide"
                    ? 0.5
                    : e.target.value === "spin"
                      ? 15
                      : 90,
                active: e.target.value === "spin",
              });
          }}
        >
          <option value="none">{uiText("Ninguno")}</option>
          <option value="hinge">{uiText("Bisagra · puerta")}</option>
          <option value="slide">{uiText("Deslizamiento · cajón")}</option>
          <option value="spin">{uiText("Rotación continua")}</option>
          <option value="switch">{uiText("Interruptor de luz")}</option>
        </select>
      </label>
      {b && (
        <>
          {!b.loop && ["hinge", "slide"].includes(b.kind) && (
            <NumberField
              label={uiText("Duración del movimiento")}
              unit="s"
              min={0.05}
              max={10}
              value={b.duration ?? 0.45}
              onChange={(duration) => change({ duration })}
            />
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={b.enabled}
              onChange={(e) => change({ enabled: e.target.checked })}
            />
            {uiText("Habilitado")}
          </label>
          {b.kind === "switch" ? (
            <label>
              {uiText("Luminaria")}
              <select
                value={b.lightId ?? ""}
                onChange={(e) => change({ lightId: e.target.value })}
              >
                <option value="">{uiText("Selecciona una luz")}</option>
                {doc.lights?.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                {uiText("Eje local")}
                <select
                  value={b.axis}
                  onChange={(e) =>
                    change({ axis: e.target.value as Behavior["axis"] })
                  }
                >
                  <option value="x">X</option>
                  <option value="y">Y</option>
                  <option value="z">Z</option>
                </select>
              </label>
              <NumberField
                label={
                  b.kind === "slide"
                    ? uiText("Desplazamiento (m)")
                    : b.kind === "spin"
                      ? uiText("Velocidad (rpm)")
                      : uiText("Ángulo (grados)")
                }
                value={b.amount}
                onChange={(amount) => change({ amount })}
              />
              {b.kind !== "slide" && (
                <div className="triple">
                  {b.pivot.map((v, i) => (
                    <NumberField
                      key={i}
                      label={uiText("Pivote {0}", ["XYZ"[i]])}
                      value={v}
                      onChange={(value) => {
                        const pivot = [...b.pivot] as Behavior["pivot"];
                        pivot[i] = value;
                        change({ pivot });
                      }}
                    />
                  ))}
                </div>
              )}
            </>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={b.active}
              onChange={(e) => change({ active: e.target.checked })}
            />
            {b.kind === "spin"
              ? uiText("Girando")
              : b.kind === "switch"
                ? uiText("Encendido")
                : uiText("Abierto")}
          </label>
          {b.kind !== "spin" && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={b.loop}
                  onChange={(e) => change({ loop: e.target.checked })}
                />
                {uiText("Repetir en el visor y el vídeo")}
              </label>
              {b.loop && (
                <NumberField
                  label={uiText("Duración del ciclo (s)")}
                  value={b.period}
                  onChange={(period) => change({ period })}
                />
              )}
            </>
          )}
          <p className="field-help">
            {uiText(
              "En Recorrer puedes pulsar esta pieza para abrirla o accionar su luz. Pivote y desplazamiento usan coordenadas locales del modelo. Revisa el espacio de giro: no hay simulación física de bisagras.",
            )}
          </p>
        </>
      )}
    </details>
  );
}
