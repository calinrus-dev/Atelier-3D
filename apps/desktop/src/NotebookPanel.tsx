import { useState } from "react";
import type { Project } from "../../../packages/document";
import {
  writeNotebookEntry,
  type NotebookEntry,
} from "../../../packages/document/notebook";
import { documentFont, t } from "../../../packages/i18n";
import { DialogBox } from "./EditorChrome";
import { useEditor } from "./store";
import { invoke, native, saveOutput } from "./backend";
import "./notebook.css";

export function NotebookPanel({
  doc,
  close,
}: {
  doc: Project;
  close: () => void;
}) {
  const entries = doc.notebook ?? [];
  const [selected, select] = useState(entries[0]?.id);
  const entry = entries.find((e) => e.id === selected) ?? entries[0];
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  function add(kind: "note" | "report") {
    let id = "";
    try {
      useEditor.getState().commit((d) => {
        id = writeNotebookEntry(d, {
          kind,
          title: kind === "note" ? t("Nueva nota") : t("Nuevo documento"),
          body: "",
        });
      });
      select(id);
      setStatus("");
    } catch (e) {
      setStatus(String(e));
    }
  }
  function update(patch: Partial<Omit<NotebookEntry, "id">>) {
    if (!entry) return;
    try {
      useEditor.getState().commit((d) => {
        const current = d.notebook?.find((n) => n.id === entry.id);
        if (!current) throw Error(t("El documento ya no existe."));
        const { id, ...fields } = current;
        writeNotebookEntry(d, { ...fields, ...patch }, id);
      });
      setStatus("");
    } catch (e) {
      setStatus(String(e));
    }
  }
  async function exportEntry(kind: "pdf" | "docx") {
    if (!entry || busy) return;
    setBusy(true);
    setStatus("");
    try {
      let bytes: Uint8Array;
      if (kind === "docx") {
        const { notebookDOCX } =
          await import("../../../packages/export-core/notebook-docx");
        bytes = notebookDOCX(doc.name, entry);
      } else {
        const [module, response] = await Promise.all([
          import("../../../packages/export-core/notebook-pdf"),
          fetch(new URL(documentFont(), document.baseURI)),
        ]);
        if (!response.ok)
          throw Error(t("No se pudo cargar la tipografía del plano"));
        bytes = await module.notebookPDF(
          doc.name,
          entry,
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
            name: entry.title || t("Sin título"),
            kind,
            room: doc.name,
            projectRevision: doc.modified,
          },
        });
      setStatus(t("{0} guardado: {1}", [kind.toUpperCase(), output.path]));
    } catch (e) {
      setStatus(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <DialogBox
      title={t("Cuaderno")}
      description={t("Notas y documentos del proyecto")}
      open
      onClose={close}
    >
      <div className="notebook">
        <nav aria-label={t("Documentos del proyecto")}>
          <button onClick={() => add("note")}>{t("Nueva nota")}</button>
          <button onClick={() => add("report")}>{t("Nuevo documento")}</button>
          {entries.map((item) => (
            <button
              key={item.id}
              aria-pressed={entry?.id === item.id}
              onClick={() => {
                select(item.id);
                setStatus("");
              }}
            >
              {item.title || t("Sin título")}
            </button>
          ))}
        </nav>
        {entry && (
          <section key={entry.id}>
            <label>
              {t("Título")}
              <input
                value={entry.title}
                maxLength={160}
                onChange={(e) => update({ title: e.target.value })}
              />
            </label>
            <label>
              {t("Tipo")}
              <select
                value={entry.kind}
                onChange={(e) =>
                  update({ kind: e.target.value as NotebookEntry["kind"] })
                }
              >
                <option value="note">{t("Nota")}</option>
                <option value="brief">{t("Encargo")}</option>
                <option value="report">{t("Memoria")}</option>
              </select>
            </label>
            <label>
              {t("Texto")}
              <textarea
                value={entry.body}
                maxLength={32000}
                onChange={(e) => update({ body: e.target.value })}
              />
            </label>
            <details>
              <summary>{t("Presentación del documento")}</summary>
              <div className="notebook-fields">
                <label>
                  {t("Estudio")}
                  <input
                    value={entry.studio ?? ""}
                    maxLength={140}
                    onChange={(e) => update({ studio: e.target.value })}
                  />
                </label>
                <label>
                  {t("Destinatario")}
                  <input
                    value={entry.recipient ?? ""}
                    maxLength={140}
                    onChange={(e) => update({ recipient: e.target.value })}
                  />
                </label>
                <label>
                  {t("Color de acento")}
                  <input
                    type="color"
                    value={entry.accent ?? "#416455"}
                    onChange={(e) => update({ accent: e.target.value })}
                  />
                </label>
                <label>
                  {t("Papel")}
                  <select
                    value={entry.paper ?? "A4"}
                    onChange={(e) =>
                      update({
                        paper: e.target.value as NotebookEntry["paper"],
                      })
                    }
                  >
                    <option>A4</option>
                    <option>Letter</option>
                  </select>
                </label>
              </div>
            </details>
            <div className="row">
              <button
                disabled={busy || !entry.body.trim()}
                className="primary"
                onClick={() => void exportEntry("pdf")}
              >
                {t("Exportar PDF")}
              </button>
              <button
                disabled={busy || !entry.body.trim()}
                onClick={() => void exportEntry("docx")}
              >
                {t("Exportar Word")}
              </button>
              <button
                onClick={() =>
                  useEditor.getState().commit((d) => {
                    d.notebook = d.notebook?.filter((n) => n.id !== entry.id);
                  })
                }
              >
                {t("Eliminar")}
              </button>
            </div>
          </section>
        )}
      </div>
      {status && <p role="status">{status}</p>}
    </DialogBox>
  );
}
