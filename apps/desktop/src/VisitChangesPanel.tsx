import { useState } from "react";
import { t as uiText } from "../../../packages/i18n";
import type { Project } from "../../../packages/document";
import { applyLiveChanges } from "../../../packages/document/live-session";

/** What somebody changed on the published page or in the headset comes back as
 * one undoable edit of the original project. */
export function VisitChangesPanel({
  doc,
  commit,
}: {
  doc: Project;
  commit: (edit: (d: Project) => void) => void;
}) {
  const [message, setMessage] = useState("");
  const open = async (file: File) => {
    try {
      if (file.size > 8 * 1024 * 1024)
        throw Error(uiText("El archivo no contiene cambios de una visita."));
      let content: unknown;
      try {
        content = JSON.parse(await file.text());
      } catch {
        throw Error(uiText("El archivo no contiene cambios de una visita."));
      }
      const {
        document: next,
        applied,
        skipped,
      } = applyLiveChanges(doc, content);
      commit((d) => {
        if (d.id !== doc.id || d.modified !== doc.modified)
          throw Error(
            uiText(
              "El proyecto cambió durante la revisión. Vuelve a comparar el archivo.",
            ),
          );
        d.nodes = next.nodes;
        d.selections = next.selections;
      });
      setMessage(
        [
          uiText("Cambios aplicados: {0}. Puedes deshacer.", [applied]),
          skipped.length
            ? uiText("Sin aplicar, ya no existen o están bloqueadas: {0}", [
                skipped.join(", "),
              ])
            : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };
  return (
    <section className="architecture-panel">
      <h3>{uiText("Cambios de una visita")}</h3>
      <label>
        {uiText("Abrir cambios guardados en la web o en VR")}
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void open(file);
          }}
        />
      </label>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
