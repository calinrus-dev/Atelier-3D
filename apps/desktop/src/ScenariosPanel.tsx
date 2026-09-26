import { invoke, native, saveOutput } from "./backend";
import type { ComparisonCapture } from "../../../packages/viewer-runtime/comparison-render";
import { useState } from "react";
import type { CameraState, Project } from "../../../packages/document";
import { AssetCache } from "../../../packages/scene-core";
import {
  captureScenario,
  restoreScenario,
} from "../../../packages/document/scenarios";
import { ScenarioCompare } from "../../../packages/viewer-runtime/ScenarioCompare";

export function ScenariosPanel({
  document: doc,
  cache,
  camera,
  onChange,
}: {
  document: Project;
  cache: AssetCache;
  camera: CameraState;
  onChange: (update: (d: Project) => void) => void;
}) {
  const [exporting, setExporting] = useState(false);
  async function exportComparison(
    format: "png" | "pdf",
    capture: ComparisonCapture,
  ) {
    if (exporting) return;
    setExporting(true);
    setMessage("");
    try {
      const { renderComparison, comparisonPDF } =
        await import("../../../packages/viewer-runtime/comparison-render");
      const frozen = structuredClone(capture),
        png = await renderComparison(frozen, cache),
        bytes = format === "pdf" ? await comparisonPDF(png, doc.name) : png,
        result = await saveOutput(format, bytes);
      if (native)
        await invoke("output_record", {
          item: {
            exportId: result.id,
            path: result.path,
            projectId: doc.id,
            name: doc.name + " · Comparación",
            kind: format,
            room: frozen.leftLabel + " / " + frozen.rightLabel,
            projectRevision: doc.modified,
          },
        });
      setMessage("Comparación guardada en el historial de exportaciones.");
    } catch (e) {
      setMessage(String(e));
    } finally {
      setExporting(false);
    }
  }
  const [name, setName] = useState(""),
    [message, setMessage] = useState("");
  return (
    <div className="scenarios-panel">
      <ScenarioCompare
        document={doc}
        cache={cache}
        initialCamera={camera}
        exporting={exporting}
        onExport={(format, capture) => void exportComparison(format, capture)}
      />
      <div className="row">
        <label>
          Nuevo escenario
          <input
            value={name}
            maxLength={80}
            placeholder="Por ejemplo: Estado inicial"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          disabled={!name.trim() || doc.snapshots.length >= 12}
          onClick={() => {
            onChange((d) => {
              d.snapshots.push(captureScenario({ ...d, camera }, name));
            });
            setName("");
          }}
        >
          Guardar estado actual
        </button>
      </div>
      <div className="scenario-list">
        {doc.snapshots.map((s) => (
          <div className="row" key={s.id}>
            <input
              aria-label={`Nombre de ${s.label}`}
              defaultValue={s.label}
              maxLength={80}
              onBlur={(e) => {
                const value = e.target.value.trim();
                if (!value) {
                  e.target.value = s.label;
                  return;
                }
                if (value !== s.label)
                  onChange((d) => {
                    d.snapshots.find((n) => n.id === s.id)!.label = value;
                  });
              }}
            />
            <button
              onClick={() => {
                onChange((d) => Object.assign(d, restoreScenario(d, s)));
                setMessage(`Aplicado: ${s.label}. Puedes deshacer el cambio.`);
              }}
            >
              Aplicar
            </button>
            <button
              onClick={() => {
                onChange((d) => {
                  d.snapshots = d.snapshots.filter((n) => n.id !== s.id);
                });
                setMessage("Escenario retirado. Puedes deshacer el cambio.");
              }}
            >
              Eliminar
            </button>
          </div>
        ))}
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
