import type { Project } from "../../../packages/document";
import { defaultLighting } from "../../../packages/document";
import {
  defaultSection,
  measuredDistance,
  type Section,
} from "../../../packages/document/precision";
import { NumberField } from "./Fields";
import { useState } from "react";
import { clearanceWarnings } from "../../../packages/scene-core/clearance";
export function PrecisionPanel({
  doc,
  commit,
  measuring,
  setMeasuring,
}: {
  doc: Project;
  commit: (edit: (d: Project) => void) => void;
  measuring: boolean;
  setMeasuring: (v: boolean) => void;
}) {
  const section = doc.lighting?.section ?? defaultSection;
  const [clearance, setClearance] = useState(0.8);
  const warnings = clearanceWarnings(doc, clearance);
  const change = (patch: Partial<Section>) =>
    commit((d) => {
      d.lighting = {
        ...(d.lighting ?? defaultLighting),
        section: { ...section, ...patch },
      };
    });
  return (
    <div className="precision-panel">
      <h3>Medir y seccionar</h3>
      <button
        className={measuring ? "primary" : ""}
        aria-pressed={measuring}
        disabled={!measuring && (doc.measurements?.length ?? 0) >= 100}
        onClick={() => setMeasuring(!measuring)}
      >
        {measuring ? "Terminar medición · Esc" : "Medir dos puntos"}
      </button>
      <p className="field-help">
        Marca dos puntos sobre la geometría. Las cotas se guardan en coordenadas
        del proyecto y aparecen en la imagen exportada.
      </p>
      <section>
        <h4>Corte de sección</h4>
        <label className="check">
          <input
            type="checkbox"
            checked={section.enabled}
            onChange={(e) => change({ enabled: e.target.checked })}
          />
          Activar sección
        </label>
        <label>
          Eje del corte
          <select
            value={section.axis}
            onChange={(e) =>
              change({ axis: e.target.value as Section["axis"] })
            }
          >
            <option value="x">X · Lateral</option>
            <option value="y">Y · Altura</option>
            <option value="z">Z · Profundidad</option>
          </select>
        </label>
        <NumberField
          label="Posición del corte"
          value={section.position}
          onChange={(position) => change({ position })}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={section.flip}
            onChange={(e) => change({ flip: e.target.checked })}
          />
          Invertir lado visible
        </label>
        <p className="field-help">
          El corte afecta al visor y al render; conserva la geometría del
          proyecto.
        </p>
      </section>
      <section>
        <h4>Revisar pasos</h4>
        <NumberField
          label="Ancho de referencia"
          unit="m"
          value={clearance}
          onChange={(n) => {
            if (n < 0.3 || n > 2) throw Error("Usa entre 0,3 y 2 m");
            setClearance(n);
          }}
        />
        {warnings.length ? (
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>
                {w.name} · {w.width.toFixed(2)} m
              </li>
            ))}
          </ul>
        ) : (
          <p>No hay huecos parametrizados por debajo de esta referencia.</p>
        )}
        <p className="field-help">
          Comprueba el ancho geométrico de puertas y pasos. No certifica
          accesibilidad ni descuenta el espacio ocupado por muebles u hojas
          abiertas.
        </p>
      </section>
      <h4>Cotas guardadas</h4>
      {(doc.measurements ?? []).map((m) => (
        <div className="measurement-row" key={m.id}>
          <label className="check">
            <input
              type="checkbox"
              checked={m.visible}
              onChange={(e) =>
                commit((d) => {
                  d.measurements!.find((v) => v.id === m.id)!.visible =
                    e.target.checked;
                })
              }
            />
            {m.name} · {measuredDistance(m).toFixed(3)} m
          </label>
          <button
            aria-label={`Eliminar ${m.name}`}
            onClick={() =>
              commit((d) => {
                d.measurements = d.measurements?.filter((v) => v.id !== m.id);
              })
            }
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
