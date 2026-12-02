import { t as uiText, documentFont } from "../../../packages/i18n";
import { useState } from "react";
import type { Project } from "../../../packages/document";
import { defaultBudget } from "../../../packages/document/commercial";
import { budgetLines } from "../../../packages/export-core/budget";
import { NumberField } from "./Fields";
import { invoke, native, saveOutput } from "./backend";
export function BudgetPanel({
  doc,
  commit,
  capture,
}: {
  doc: Project;
  commit: (edit: (d: Project) => void) => void;
  capture: () => Promise<Uint8Array>;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const data = budgetLines(doc),
    settings = doc.budget ?? defaultBudget;
  const change = (patch: Partial<typeof settings>) =>
    commit((d) => {
      d.budget = { ...settings, ...patch };
    });
  return (
    <div className="budget-panel">
      <div className="budget-options">
        <label>
          {uiText("Referencia")}
          <input
            value={settings.reference}
            maxLength={120}
            onChange={(e) => change({ reference: e.target.value })}
          />
        </label>
        <label>
          {uiText("Moneda")}
          <select
            value={settings.currency}
            onChange={(e) =>
              change({ currency: e.target.value as typeof settings.currency })
            }
          >
            <option>{uiText("EUR")}</option>
            <option>{uiText("USD")}</option>
            <option>{uiText("GBP")}</option>
          </select>
        </label>
        <NumberField
          label={uiText("Impuestos (%)")}
          value={settings.tax}
          onChange={(tax) => change({ tax })}
        />
        <NumberField
          label={uiText("Suelo por m²")}
          value={settings.floorRate}
          onChange={(floorRate) => change({ floorRate })}
        />
        <NumberField
          label={uiText("Pared por m² · bruto")}
          value={settings.wallRate}
          onChange={(wallRate) => change({ wallRate })}
        />
      </div>
      <p>
        {uiText("Superficie de estancias:")}{" "}
        <strong>{data.floor.toFixed(2)} m²</strong>
        {uiText(
          ". Introduce precios desde la ficha de cada pieza; los conceptos sin precio no suman al total.",
        )}
      </p>
      <div className="budget-table">
        <table>
          <thead>
            <tr>
              <th>{uiText("Concepto")}</th>
              <th>{uiText("Cantidad")}</th>
              <th>{uiText("Precio")}</th>
              <th>{uiText("Importe")}</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.map((line, i) => (
              <tr key={i}>
                <td>
                  {line.name}
                  <small>{line.sku}</small>
                </td>
                <td>
                  {line.kind === "supply" ? Number(line.quantity.toFixed(3)) : line.quantity.toFixed(line.unit === "ud" ? 0 : 2)}{" "}
                  {line.unit}
                </td>
                <td>
                  {line.price === null
                    ? uiText("Sin precio")
                    : line.price.toFixed(2)}
                </td>
                <td>{line.total?.toFixed(2) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label>
        {uiText("Notas")}
        <textarea
          value={settings.notes}
          maxLength={2000}
          rows={3}
          onChange={(e) => change({ notes: e.target.value })}
        />
      </label>
      <div className="budget-footer">
        <strong>
          {uiText("Total:")} {data.total.toFixed(2)} {settings.currency}
        </strong>
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError("");
            setMessage(uiText("Preparando PDF…"));
            void (async () => {
              const [{ budgetPDF }, image, response] = await Promise.all([
                import("../../../packages/export-core/budget-pdf"),
                capture(),
                fetch(new URL(documentFont(), document.baseURI)),
              ]);
              if (!response.ok)
                throw Error(uiText("No se pudo cargar la fuente del PDF"));
              const pdf = await budgetPDF(
                doc,
                image,
                await response.arrayBuffer(),
              );
              const output = await saveOutput("pdf", pdf);
              if (native)
                await invoke("output_record", {
                  item: {
                    projectId: doc.id,
                    room: "Proyecto",
                    kind: "pdf",
                    name: uiText("Presupuesto · {0}", [doc.name]),
                    path: output.path,
                    exportId: output.id,
                  },
                });
              setMessage(
                uiText(
                  "PDF guardado. Disponible en el historial de exportaciones.",
                ),
              );
            })()
              .catch((e) => {
                setError(String(e));
                setMessage("");
              })
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Generando…" : uiText("Exportar presupuesto PDF")}
        </button>
      </div>
      <p role="status">{message}</p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
