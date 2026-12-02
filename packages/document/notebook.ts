import { z } from "zod";
import type { Project } from "./index";
import { t } from "../i18n";

export const notebookFields = z.strictObject({
  kind: z.enum(["note", "brief", "report"]),
  title: z.string().max(160),
  body: z.string().max(32000),
  studio: z.string().max(140).optional(),
  recipient: z.string().max(140).optional(),
  accent: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  paper: z.enum(["A4", "Letter"]).optional(),
});
export const notebookEntrySchema = notebookFields
  .extend({ id: z.uuid() })
  .strict();
export type NotebookEntry = z.infer<typeof notebookEntrySchema>;
export const notebookSchema = z
  .array(notebookEntrySchema)
  .max(80)
  .refine(
    (entries) =>
      new Set(entries.map((e) => e.id)).size === entries.length &&
      entries.reduce((sum, e) => sum + e.body.length, 0) <= 500000,
    { message: "Notebook limits exceeded" },
  );

export function writeNotebookEntry(
  doc: Project,
  fields: z.infer<typeof notebookFields>,
  id?: string,
): string {
  const values = notebookFields.parse(fields);
  const items = [...(doc.notebook ?? [])];
  const index = id ? items.findIndex((item) => item.id === id) : items.length;
  if (index < 0) throw Error(t("El documento ya no existe."));
  const key = id ?? crypto.randomUUID();
  items[index] = { ...items[index], ...values, id: key };
  if (
    items.length > 80 ||
    items.reduce((sum, e) => sum + e.body.length, 0) > 500000
  )
    throw Error(t("El cuaderno ha alcanzado su límite de texto o documentos."));
  doc.notebook = items;
  return key;
}
