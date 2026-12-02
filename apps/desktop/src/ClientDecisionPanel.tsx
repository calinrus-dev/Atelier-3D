import { useState } from "react";
import { t as uiText, documentFont } from "../../../packages/i18n";
import type { Project } from "../../../packages/document";
import {
  applyClientScenario,
  importClientChoice,
  reviewChoice,
} from "../../../packages/export-core/client-offer";
import { native, invoke, saveOutput } from "./backend";
import { quantitiesCSV } from "../../../packages/export-core/quantities";

export function ClientDecisionPanel({
  doc,
  commit,
}: {
  doc: Project;
  commit: (edit: (d: Project) => void) => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const decision = doc.clientDecision;
  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage("");
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  };
  const change = (edit: (d: Project) => void) =>
    commit((d) => {
      if (d.id !== doc.id || d.modified !== doc.modified)
        throw Error(
          uiText(
            "El proyecto cambió durante la revisión. Vuelve a comparar el archivo.",
          ),
        );
      edit(d);
    });
  const exportChoice = async (kind: "pdf" | "csv") => {
    const { scoped, choice, studio } = await reviewChoice(doc, decision);
    const reference = {
      label: choice.label,
      revision: choice.revision,
      studio,
    };
    let bytes: Uint8Array;
    if (kind === "csv") bytes = quantitiesCSV(scoped, reference);
    else {
      const [{ budgetPDF }, font] = await Promise.all([
        import("../../../packages/export-core/budget-pdf"),
        fetch(new URL(documentFont(), document.baseURI)),
      ]);
      if (!font.ok) throw Error(uiText("No se pudo cargar la fuente del PDF"));
      bytes = await budgetPDF(
        scoped,
        new Uint8Array(),
        await font.arrayBuffer(),
        reference,
      );
    }
    const output = await saveOutput(kind, bytes);
    if (native)
      await invoke("output_record", {
        item: {
          projectId: doc.id,
          projectRevision: doc.modified,
          exportId: output.id,
          path: output.path,
          name: choice.label,
          kind,
          room: choice.revision.slice(0, 12),
        },
      });
    return kind === "pdf"
      ? uiText("Presupuesto elegido exportado.")
      : uiText("Cantidades elegidas exportadas.");
  };
  return (
    <section className="architecture-panel">
      <h3>{uiText("Elección del cliente")}</h3>
      <label>
        {uiText("Importar elección del cliente")}
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            void run(async () => {
              await importClientChoice(doc, file, commit);
              return uiText("Elección registrada en el proyecto.");
            });
          }}
        />
      </label>
      {decision && (
        <>
          <p>
            <strong>{decision.label}</strong> ·{" "}
            {new Intl.NumberFormat(undefined, {
              style: "currency",
              currency: decision.currency,
            }).format(decision.total)}{" "}
            · {uiText("Revisión")} {decision.revision.slice(0, 12)}
          </p>
          <div className="row">
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const { scenario, scoped } = await reviewChoice(
                    doc,
                    decision,
                  );
                  change((d) =>
                    Object.assign(d, applyClientScenario(d, scenario, scoped)),
                  );
                  return uiText("Aplicado: {0}. Puedes deshacer el cambio.", [
                    decision.label,
                  ]);
                })
              }
            >
              {uiText("Aplicar propuesta elegida")}
            </button>
            <button
              disabled={busy}
              onClick={() => void run(() => exportChoice("pdf"))}
            >
              {uiText("Exportar presupuesto elegido")}
            </button>
            <button
              disabled={busy}
              onClick={() => void run(() => exportChoice("csv"))}
            >
              {uiText("Exportar cantidades elegidas (CSV)")}
            </button>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
