import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { newProject } from "../packages/document";
import {
  notebookSchema,
  writeNotebookEntry,
} from "../packages/document/notebook";
import { notebookDOCX } from "../packages/export-core/notebook-docx";

describe("cuaderno de proyecto", () => {
  it("mantiene la identidad y los datos de presentación al revisar el texto", () => {
    const doc = newProject("Estudio");
    const note = {
      kind: "note" as const,
      title: "Luz",
      body: "A",
      studio: "Taller",
    };
    const id = writeNotebookEntry(doc, note);
    writeNotebookEntry(doc, { kind: "report", title: "Luz", body: "B" }, id);
    expect(doc.notebook).toEqual([{ ...note, id, kind: "report", body: "B" }]);
    expect(() => writeNotebookEntry(doc, note, crypto.randomUUID())).toThrow();
    expect(
      notebookSchema.safeParse([...doc.notebook!, ...doc.notebook!]).success,
    ).toBe(false);
  });
  it("rechaza el exceso agregado sin mutar el documento abierto", () => {
    const doc = newProject("Estudio");
    const fields = {
      kind: "brief" as const,
      title: "Planta baja",
      body: "x".repeat(32000),
    };
    for (let i = 0; i < 15; i++) writeNotebookEntry(doc, fields);
    const previous = doc.notebook;
    expect(() => writeNotebookEntry(doc, fields)).toThrow();
    expect(doc.notebook).toBe(previous);
  });
  it("conserva contenido Unicode, escapa XML y empaqueta un documento de carta editable", () => {
    const doc = newProject("Reforma");
    writeNotebookEntry(doc, {
      kind: "report",
      title: "Área & <luz>",
      studio: "Ö Madrid",
      recipient: "Ana",
      accent: "#ff00ee",
      paper: "Letter",
      body: "夏\nDos líneas " + String.fromCharCode(0, 0xffff, 0xd800),
    });
    const pkg = unzipSync(notebookDOCX(doc.name, doc.notebook![0]));
    const main = strFromU8(pkg["word/document.xml"]);
    for (const text of [
      "Área &amp; &lt;luz&gt;",
      "Ö Madrid",
      "Ana",
      "夏",
      "Dos líneas",
      "FF00EE".toLowerCase(),
      'w:w="12240" w:h="15840"',
    ])
      expect(main).toContain(text);
    expect(main).toContain('w:header="480" w:footer="480" w:gutter="0"');
    expect(main).not.toContain(String.fromCharCode(0xffff));
    expect(strFromU8(pkg["word/footer1.xml"])).toContain("PAGE");
    expect(strFromU8(pkg["_rels/.rels"])).toContain("word/document.xml");
  });
});
