import { t as uiText } from "../../../packages/i18n";
import type { Project } from "../../../packages/document";
import { PlanReferencesPanel } from "./PlanReferencesPanel";
import { PassageAnalysis } from "./PassageAnalysis";
import { defaultLighting } from "../../../packages/document";
import {
  defaultSection,
  type Section,
} from "../../../packages/document/precision";
import { NumberField } from "./Fields";
import { useEffect, useRef, useState } from "react";
import {
  clearanceWarnings,
  geometryClearances,
  type GeometryClearance,
} from "../../../packages/scene-core/clearance";
import type { BuiltScene } from "../../../packages/viewer-runtime/Viewport";
import { localBounds } from "../../../packages/scene-core";
import { applyMeasurementEdit } from "../../../packages/document/dimensions";
import { MeasurementEditor } from "./MeasurementEditor";
export function PrecisionPanel({
  doc,
  commit,
  measuring,
  setMeasuring,
  built,
  selected,
  unit,
  setUnit,
}: {
  doc: Project;
  commit: (edit: (d: Project) => void) => void;
  measuring: boolean;
  setMeasuring: (v: boolean) => void;
  built: BuiltScene | null;
  selected: string | null;
  unit: "m" | "cm" | "mm";
  setUnit: (unit: "m" | "cm" | "mm") => void;
}) {
  const section = doc.lighting?.section ?? defaultSection;
  const [clearance, setClearance] = useState(0.8);
  const [geometry, setGeometry] = useState<GeometryClearance[]>([]),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState("");
  const scan = useRef<AbortController | null>(null);
  useEffect(() => () => scan.current?.abort(), []);
  const addDimensions = () => {
    const object = selected && built?.map.get(selected);
    if (!object) return;
    const b = localBounds(object);
    if (b.isEmpty()) return;
    commit((d) => {
      for (const axis of ["x", "y", "z"] as const) {
        const a = b.min.clone(),
          end = b.min.clone();
        end[axis] = b.max[axis];
        if (
          object
            .localToWorld(a.clone())
            .distanceTo(object.localToWorld(end.clone())) < 0.0001
        )
          continue;
        applyMeasurementEdit(d, {
          action: "insert",
          name: uiText("{0} · {1}", [
            doc.nodes.find((n) => n.id === selected)?.name ?? "Selección",
            axis.toUpperCase(),
          ]),
          a: { nodeId: selected!, point: a.toArray() },
          b: { nodeId: selected!, point: end.toArray() },
          visible: true,
          unit,
        });
      }
    });
  };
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
      <h3>{uiText("Medir y seccionar")}</h3>
      <PlanReferencesPanel doc={doc} commit={commit} />
      {doc.nodes.some((n) => n.referenceImage) && (
        <label className="check">
          <input
            type="checkbox"
            checked={doc.nodes.some((n) => n.referenceImage && n.visible)}
            onChange={(e) =>
              commit((d) => {
                for (const n of d.nodes.filter((n) => n.referenceImage))
                  n.visible = e.target.checked;
              })
            }
          />
          {uiText("Mostrar plano calibrado")}
        </label>
      )}
      <div className="row">
        <label>
          {uiText("Unidad de las nuevas cotas")}
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as typeof unit)}
          >
            <option value="m">{uiText("Metros")}</option>
            <option value="cm">{uiText("Centímetros")}</option>
            <option value="mm">{uiText("Milímetros")}</option>
          </select>
        </label>
        <button
          disabled={!selected || !built || (doc.measurements?.length ?? 0) > 97}
          onClick={addDimensions}
        >
          {uiText("Acotar selección · X, Y, Z")}
        </button>
      </div>
      <button
        className={measuring ? "primary" : ""}
        aria-pressed={measuring}
        disabled={!measuring && (doc.measurements?.length ?? 0) >= 100}
        onClick={() => setMeasuring(!measuring)}
      >
        {measuring
          ? uiText("Terminar medición · Esc")
          : uiText("Medir dos puntos")}
      </button>
      <p className="field-help">
        {uiText(
          "Marca dos puntos sobre la geometría para asociar la cota a los objetos. En planta se mide la distancia horizontal.",
        )}
      </p>
      <section>
        <h4>{uiText("Corte de sección")}</h4>
        <label className="check">
          <input
            type="checkbox"
            checked={section.enabled}
            onChange={(e) => change({ enabled: e.target.checked })}
          />
          {uiText("Activar sección")}
        </label>
        <label>
          {uiText("Eje del corte")}
          <select
            value={section.axis}
            onChange={(e) =>
              change({ axis: e.target.value as Section["axis"] })
            }
          >
            <option value="x">{uiText("X · Lateral")}</option>
            <option value="y">{uiText("Y · Altura")}</option>
            <option value="z">{uiText("Z · Profundidad")}</option>
          </select>
        </label>
        <NumberField
          label={uiText("Posición del corte")}
          value={section.position}
          onChange={(position) => change({ position })}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={section.flip}
            onChange={(e) => change({ flip: e.target.checked })}
          />
          {uiText("Invertir lado visible")}
        </label>
        <p className="field-help">
          {uiText(
            "El corte afecta al visor y al render; conserva la geometría del proyecto.",
          )}
        </p>
      </section>
      <section>
        <h4>{uiText("Revisar pasos")}</h4>
        <PassageAnalysis doc={doc} built={built} width={clearance} />
        <NumberField
          label={uiText("Ancho de referencia")}
          unit="m"
          value={clearance}
          onChange={(n) => {
            if (n < 0.3 || n > 2) throw Error(uiText("Usa entre 0,3 y 2 m"));
            scan.current?.abort();
            setGeometry([]);
            setBusy(false);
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
          <p>
            {uiText(
              "No hay huecos parametrizados por debajo de esta referencia.",
            )}
          </p>
        )}
        <p className="field-help">
          {uiText(
            "Comprueba el ancho geométrico de puertas y pasos. No certifica accesibilidad ni descuenta el espacio ocupado por muebles u hojas abiertas.",
          )}
        </p>
        <button
          disabled={!built || busy}
          onClick={() => {
            const abort = new AbortController();
            scan.current = abort;
            setBusy(true);
            setError("");
            setProgress(0);
            void geometryClearances(
              doc,
              built!.group,
              clearance,
              abort.signal,
              setProgress,
            )
              .then((results) => {
                if (!abort.signal.aborted) setGeometry(results);
              })
              .catch((e) => {
                if (!abort.signal.aborted) setError(String(e));
              })
              .finally(() => {
                if (!abort.signal.aborted) setBusy(false);
              });
          }}
        >
          {uiText("Analizar separación entre muebles y paredes")}
        </button>
        {busy && (
          <progress
            value={progress}
            max={1}
            aria-label={uiText("Análisis de separaciones")}
          />
        )}
        <p className="field-help">
          {uiText(
            "Se muestrean superficies reales a 65, 90 y 110 cm del suelo. Revisa cada separación en su contexto antes de interpretarla como zona de paso.",
          )}
        </p>
        {error && <p role="alert">{error}</p>}
        {geometry.map((g, i) => (
          <div className="measurement-row" key={`${g.sourceId}-${g.targetId}`}>
            <span>
              {g.name} · {(g.width * 100).toFixed(1)} cm
            </span>
            <button
              disabled={(doc.measurements?.length ?? 0) >= 100}
              onClick={() =>
                commit((d) => {
                  applyMeasurementEdit(d, {
                    action: "insert",
                    name: uiText("Separación {0}", [i + 1]),
                    a: { point: g.a },
                    b: { point: g.b },
                    visible: true,
                    tone: "warning",
                    unit,
                  });
                })
              }
            >
              {uiText("Marcar")}
            </button>
          </div>
        ))}
      </section>
      <h4>{uiText("Cotas guardadas")}</h4>
      <MeasurementEditor doc={doc} commit={commit} unit={unit} />
    </div>
  );
}
