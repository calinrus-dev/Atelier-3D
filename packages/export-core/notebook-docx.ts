import { documentText } from "./notebook-text";
import { strToU8, zipSync } from "fflate";
import type { NotebookEntry } from "../document/notebook";
import { t } from "../i18n";

const xml = (s: string) =>
  documentText(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
const main = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const rel =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRel =
  "http://schemas.openxmlformats.org/package/2006/relationships";

export function notebookDOCX(
  project: string,
  entry: NotebookEntry,
): Uint8Array {
  const title = entry.title || t("Sin título"),
    accent = (entry.accent ?? "#416455").slice(1);
  function paragraph(
    text: string,
    size: number,
    bold = false,
    color = "252B28",
    after = 100,
  ) {
    return `<w:p><w:pPr><w:spacing w:after="${after}"/></w:pPr><w:r><w:rPr>${bold ? "<w:b/>" : ""}<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
  }
  const paragraphs = [
    paragraph(entry.studio || project, 22, true, accent),
    paragraph(title, 42, true),
    entry.studio ? paragraph(project, 20) : "",
    entry.recipient ? paragraph(t("Para {0}", [entry.recipient]), 20) : "",
    ...entry.body
      .replaceAll("\r\n", "\n")
      .split("\n")
      .map((line) => paragraph(line, 22, false, "252B28", 65)),
  ];
  const [w, h] = entry.paper === "Letter" ? [12240, 15840] : [11906, 16838];
  const files: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${packageRel}"><Relationship Id="doc" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `<Relationships xmlns="${packageRel}"><Relationship Id="footer" Type="${rel}/footer" Target="footer1.xml"/></Relationships>`,
    "word/footer1.xml": `<w:ftr xmlns:w="${main}"><w:p><w:fldSimple w:instr="PAGE"/></w:p></w:ftr>`,
    "word/document.xml": `<w:document xmlns:w="${main}" xmlns:r="${rel}"><w:body>${paragraphs.join("")}<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="${w}" w:h="${h}"/><w:pgMar w:top="960" w:right="960" w:bottom="1080" w:left="960" w:header="480" w:footer="480" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, value]) => [
        name,
        strToU8(
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + value,
        ),
      ]),
    ),
  );
}
