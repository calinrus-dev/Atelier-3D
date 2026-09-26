import { t as uiText, documentFont } from "../../../packages/i18n";
import { useState } from "react";
import type { Project } from "../../../packages/document";
import { quantitiesCSV } from "../../../packages/export-core/quantities";
import type { TechnicalPlanOptions } from "../../../packages/export-core/technical-pdf";
import { invoke, native, saveOutput } from "./backend";
export function TechnicalExportPanel({ doc }: { doc: Project }) {
  const [scale, setScale] = useState<TechnicalPlanOptions["scale"]>(50),
    [paper, setPaper] = useState<TechnicalPlanOptions["paper"]>("A3"),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const save = async (kind: "pdf" | "csv") => {
    setBusy(true);
    setMessage("");
    try {
      let bytes: Uint8Array;
      if (kind === "csv") bytes = quantitiesCSV(doc);
      else {
        const [{ technicalPDF }, response] = await Promise.all([
          import("../../../packages/export-core/technical-pdf"),
          fetch(new URL(documentFont(), document.baseURI)),
        ]);
        if (!response.ok)
          throw Error(uiText("No se pudo cargar la tipografía del plano"));
        bytes = await technicalPDF(
          doc,
          { scale, paper },
          await response.arrayBuffer(),
        );
      }
      const output = await saveOutput(kind, bytes);
      if (native)
        await invoke("output_record", {
          item: {
            exportId: output.id,
            path: output.path,
            projectId: doc.id,
            name: uiText("{0} · {1}", [
              doc.name,
              kind === "pdf" ? `Plano 1:${scale}` : "Piezas y superficies",
            ]),
            kind,
            room: "Proyecto",
            projectRevision: doc.modified,
          },
        });
      setMessage(
        uiText("{0} guardado: {1}", [kind.toUpperCase(), output.path]),
      );
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="technical-export">
      <summary>{uiText("Planos y cantidades")}</summary>
      <div className="row">
        <label>
          {uiText("Escala")}
          <select
            value={scale}
            disabled={busy}
            onChange={(e) =>
              setScale(Number(e.target.value) as TechnicalPlanOptions["scale"])
            }
          >
            <option value={20}>1:20</option>
            <option value={50}>1:50</option>
            <option value={100}>1:100</option>
          </select>
        </label>
        <label>
          {uiText("Papel")}
          <select
            value={paper}
            disabled={busy}
            onChange={(e) =>
              setPaper(e.target.value as TechnicalPlanOptions["paper"])
            }
          >
            <option>A3</option>
            <option>A4</option>
          </select>
        </label>
        <button disabled={busy} onClick={() => void save("pdf")}>
          {uiText("Guardar plano PDF")}
        </button>
        <button disabled={busy} onClick={() => void save("csv")}>
          {uiText("Exportar cantidades CSV")}
        </button>
      </div>
      <p className="field-help">
        {uiText(
          "PDF vectorial por plantas a escala, con cotas y superficies. Las hojas adicionales mantienen la escala. CSV incluye precios solo cuando están definidos.",
        )}
      </p>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
