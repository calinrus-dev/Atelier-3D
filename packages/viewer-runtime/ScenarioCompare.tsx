import { t as uiText } from "../i18n";
import type { ComparisonCapture } from "./comparison-render";
import { useMemo, useState } from "react";
import type { CameraState, Project } from "../document";
import { scenarioDocument } from "../document/scenarios";
import { AssetCache } from "../scene-core";
import { Viewport } from "./Viewport";

export function ScenarioCompare({
  document: doc,
  cache,
  initialCamera,
  onExport,
  exporting = false,
}: {
  document: Project;
  cache: AssetCache;
  initialCamera?: CameraState;
  exporting?: boolean;
  onExport?: (format: "png" | "pdf", capture: ComparisonCapture) => void;
}) {
  const [left, setLeft] = useState(doc.snapshots[0]?.id ?? "current");
  const [right, setRight] = useState("current");
  const [split, setSplit] = useState(50),
    [camera, setCamera] = useState(initialCamera ?? doc.camera);
  const [cutaway, setCutaway] = useState(doc.lighting?.cutaway ?? true);
  const [mode, setMode] = useState<"curtain" | "switch">("curtain"),
    [side, setSide] = useState(0);
  const resolve = (id: string) => {
    const s = doc.snapshots.find((s) => s.id === id);
    return s ? scenarioDocument(doc, s) : doc;
  };
  const a = useMemo(() => resolve(left), [doc, left]);
  const b = useMemo(() => resolve(right), [doc, right]);
  const selector = (
    value: string,
    change: (id: string) => void,
    label: string,
  ) => (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="current">{uiText("Estado actual")}</option>
        {doc.snapshots.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="scenario-compare">
      <div className="row">
        {selector(left, setLeft, "Izquierda")}
        {selector(right, setRight, "Derecha")}
        <label>
          {uiText("Comparación")}<select
            value={mode}
            onChange={(e) => setMode(e.target.value as "curtain" | "switch")}
          >
            <option value="curtain">{uiText("Cortina")}</option>
            <option value="switch">{uiText("Conmutar")}</option>
          </select>
        </label>
        {mode === "switch" && (
          <button onClick={() => setSide((v) => 1 - v)}>
            {uiText("Mostrar")}{" "}{side ? "izquierda" : "derecha"}
          </button>
        )}
      </div>
      {onExport && (
        <div className="row">
          <button
            disabled={exporting}
            onClick={() =>
              onExport("png", {
                left: a,
                right: b,
                leftLabel:
                  doc.snapshots.find((s) => s.id === left)?.label ??
                  "Estado actual",
                rightLabel:
                  doc.snapshots.find((s) => s.id === right)?.label ??
                  "Estado actual",
                camera,
                split,
                cutaway,
              })
            }
          >
            {uiText("Guardar comparación PNG")}</button>
          <button
            disabled={exporting}
            onClick={() =>
              onExport("pdf", {
                left: a,
                right: b,
                leftLabel:
                  doc.snapshots.find((s) => s.id === left)?.label ??
                  "Estado actual",
                rightLabel:
                  doc.snapshots.find((s) => s.id === right)?.label ??
                  "Estado actual",
                camera,
                split,
                cutaway,
              })
            }
          >
            {uiText("Exportar PDF")}</button>
          {exporting && <span role="status">{uiText("Preparando comparación…")}</span>}
        </div>
      )}
      <div className="scenario-stage">
        <Viewport
          document={mode === "switch" && side ? b : a}
          cache={cache}
          camera={camera}
          onCamera={setCamera}
          viewMode={camera.projection === "orthographic" ? "plan" : "scene"}
          cutaway={cutaway}
          onCutaway={setCutaway}
          guides={false}
        />
        {mode === "curtain" && (
          <div
            className="scenario-overlay"
            style={{ clipPath: `inset(0 0 0 ${split}%)` }}
          >
            <Viewport
              document={b}
              cache={cache}
              camera={camera}
              viewMode={camera.projection === "orthographic" ? "plan" : "scene"}
              cutaway={cutaway}
              guides={false}
              inputDisabled
            />
          </div>
        )}
        {mode === "curtain" && (
          <div className="scenario-divider" style={{ left: `${split}%` }} />
        )}
      </div>
      {mode === "curtain" && (
        <label className="scenario-slider">
          {uiText("Cortina ·")}{" "}{split}%
          <input
            aria-label={uiText("Posición de la cortina")}
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
          />
        </label>
      )}
    </div>
  );
}
