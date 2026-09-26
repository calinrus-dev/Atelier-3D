import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import type { Project } from "../../../packages/document";
import {
  referencePose,
  updateReference,
} from "../../../packages/document/plan-reference";
import { NumberField } from "./Fields";

export function PlanReferencesPanel({
  doc,
  commit,
}: {
  doc: Project;
  commit: (f: (d: Project) => void) => void;
}) {
  const [error, setError] = useState("");
  const roots = doc.nodes.filter((n) => n.referenceImage && !n.parentId);
  if (!roots.length) return null;
  return (
    <details className="architecture-panel">
      <summary>{uiText("Planos de referencia")}</summary>
      {roots.map((n) => {
        const pose = referencePose(n);
        const change = (patch: Parameters<typeof updateReference>[2]) => {
          try {
            commit((d) => updateReference(d, n.id, patch));
            setError("");
          } catch (e) {
            setError(String(e));
          }
        };
        return (
          <fieldset key={n.id}>
            <legend>{n.name}</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={n.visible}
                onChange={(e) => change({ visible: e.target.checked })}
              />
              {uiText("Mostrar plano")}
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={n.locked}
                onChange={(e) => change({ locked: e.target.checked })}
              />
              {uiText("Bloquear colocación")}
            </label>
            <div className="double">
              <NumberField
                label={uiText("Origen X")}
                unit="m"
                value={pose.position.x}
                onChange={(x) => change({ x })}
              />
              <NumberField
                label={uiText("Origen Z")}
                unit="m"
                value={pose.position.z}
                onChange={(z) => change({ z })}
              />
              <NumberField
                label={uiText("Giro del plano")}
                unit="°"
                value={pose.degrees}
                onChange={(degrees) => change({ degrees })}
              />
              {n.referenceSettings && (
                <NumberField
                  label={uiText("Medida de referencia")}
                  unit="m"
                  min={0.01}
                  max={200}
                  value={n.referenceSettings.referenceMetres}
                  onChange={(metres) => change({ metres })}
                />
              )}
            </div>
            {n.referenceSettings && (
              <label>
                {uiText("Opacidad")}
                <input
                  aria-label={uiText("Opacidad del plano")}
                  type="range"
                  min="0.05"
                  max="1"
                  step="0.05"
                  value={n.referenceSettings.opacity}
                  onChange={(e) => change({ opacity: Number(e.target.value) })}
                />
              </label>
            )}
            <p className="field-help">
              {uiText(
                "Los cambios afectan al plano; las paredes ya trazadas conservan sus medidas. Comprueba una segunda cota antes de continuar el calco.",
              )}
            </p>
          </fieldset>
        );
      })}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
