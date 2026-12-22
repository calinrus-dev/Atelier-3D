import { t as uiText } from "../../../packages/i18n";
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
import { ClientDecisionPanel } from "./ClientDecisionPanel";
import { VisitChangesPanel } from "./VisitChangesPanel";
import { BudgetComparison } from "./BudgetComparison";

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
      setMessage(
        uiText("Comparación guardada en el historial de exportaciones."),
      );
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
        renderComparisonDetails={(_left,_right,_leftLabel,_rightLabel,leftId,rightId) => <BudgetComparison key={JSON.stringify([doc.modified,leftId,rightId])} document={doc} leftId={leftId} rightId={rightId} />}
        onExport={(format, capture) => void exportComparison(format, capture)}
      />
      <div className="row">
        <label>
          {uiText("Nuevo escenario")}
          <input
            value={name}
            maxLength={80}
            placeholder={uiText("Por ejemplo: Estado inicial")}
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
          {uiText("Guardar estado actual")}
        </button>
      </div>
      <div className="scenario-list">
        {doc.snapshots.map((s) => (
          <div className="row" key={s.id}>
            <input
              aria-label={uiText("Nombre de {0}", [s.label])}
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
                try {
                  const restored = restoreScenario(doc, s);
                  onChange((d) => Object.assign(d, restored));
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : String(error));
                  return;
                }
                setMessage(
                  uiText("Aplicado: {0}. Puedes deshacer el cambio.", [
                    s.label,
                  ]),
                );
              }}
            >
              {uiText("Aplicar")}
            </button>
            <button
              onClick={() => {
                onChange((d) => {
                  d.snapshots = d.snapshots.filter((n) => n.id !== s.id);
                });
                setMessage(
                  uiText("Escenario retirado. Puedes deshacer el cambio."),
                );
              }}
            >
              {uiText("Eliminar")}
            </button>
          </div>
        ))}
      </div>
      <ClientDecisionPanel doc={doc} commit={onChange} />
      <VisitChangesPanel doc={doc} commit={onChange} />
      {message && <p role="status">{message}</p>}
    </div>
  );
}
