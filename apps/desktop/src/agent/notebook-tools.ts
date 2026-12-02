import { z } from "zod";
import type { Project } from "../../../../packages/document";
import { notebookFields } from "../../../../packages/document/notebook";
import { t } from "../../../../packages/i18n";
export const writeDocumentOperation = notebookFields
  .extend({ type: z.literal("write_document"), id: z.uuid().optional() })
  .strict();
const read = z.strictObject({
  id: z.uuid(),
  offset: z.number().int().min(0).optional(),
});
const list = z.strictObject({});
export const notebookTools = [
  {
    name: "list_documents",
    description:
      "Lista títulos, tipo e identificador de los escritos del cuaderno para este envío.",
    inputSchema: z.toJSONSchema(list, { io: "input" }),
  },
  {
    name: "read_document",
    description:
      "Lee hasta 8000 caracteres de un escrito de autor. Continúa por nextOffset.",
    inputSchema: z.toJSONSchema(read, { io: "input" }),
  },
  {
    name: "edit_scene",
    description:
      "Propone crear o sustituir un escrito del cuaderno. Conserva el texto que el autor no pidió modificar. Usa la revisión de get_scene y solicita aprobación.",
    inputSchema: z.toJSONSchema(
      z.strictObject({
        revision: z.string(),
        operations: z.array(writeDocumentOperation).min(1).max(32),
      }),
      { io: "input" },
    ),
  },
];
export function readNotebook(doc: Project, name: string, args: unknown) {
  if (name === "list_documents") {
    list.parse(args);
    return (doc.notebook ?? []).map(({ id, kind, title }) => ({
      id,
      kind,
      title,
    }));
  }
  const { id, offset = 0 } = read.parse(args);
  const entry = doc.notebook?.find((n) => n.id === id);
  if (!entry) throw Error(t("El documento ya no existe."));
  return {
    ...entry,
    body: entry.body.slice(offset, offset + 8000),
    nextOffset: offset + 8000 < entry.body.length ? offset + 8000 : null,
  };
}
