import { currentLocale } from "../i18n";
import { t as uiText } from "../i18n";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import "regenerator-runtime/runtime";
import type { Project } from "../document";
import type { ProposalReference } from "../document/client-choice";
import { budgetLines } from "./budget";
export async function budgetPDF(
  doc: Project,
  image: Uint8Array,
  fontBytes: ArrayBuffer,
  proposal?: ProposalReference,
) {
  const data = budgetLines(doc),
    pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(fontBytes, {
    subset: fontBytes.byteLength < 5_000_000,
  });
  pdf.setTitle(uiText("Presupuesto - {0}", [proposal ? doc.name + " · " + proposal.label : doc.name]));
  if (proposal) {
    pdf.setAuthor(proposal.studio);
    pdf.setSubject(proposal.revision);
    pdf.setKeywords([doc.id, proposal.revision]);
  }
  pdf.setCreator("Atelier 3D");
  const width = 595.28,
    height = 841.89,
    margin = 38,
    ink = rgb(0.12, 0.16, 0.14),
    muted = rgb(0.38, 0.43, 0.4),
    accent = rgb(0.25, 0.37, 0.29);
  let page = pdf.addPage([width, height]),
    y = height - margin;
  const draw = (text: string, x: number, yy: number, size = 10, color = ink) =>
    page.drawText(
      text.replaceAll("²", font.getCharacterSet().includes(178) ? "²" : "^2"),
      { x, y: yy, size, font, color },
    );
  const wrap = (text: string, max: number, size = 10, f: PDFFont = font) => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      if (
        f.widthOfTextAtSize((line ? line + " " : "") + word, size) > max &&
        line
      ) {
        lines.push(line);
        line = "";
      }
      if (f.widthOfTextAtSize(word, size) > max) {
        for (const char of word) {
          if (f.widthOfTextAtSize(line + char, size) > max) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      } else line += (line ? " " : "") + word;
    }
    if (line) lines.push(line);
    return lines;
  };
  const next = () => {
    page = pdf.addPage([width, height]);
    y = height - margin;
    draw(doc.name, margin, y, 10, muted);
    y -= 28;
  };
  const roomFor = (needed: number) => {
    if (y - needed < 55) next();
  };
  draw(uiText("Presupuesto").toUpperCase(), margin, y, 11, accent);
  y -= 32;
  for (const line of wrap(doc.name, width - margin * 2, 22)) {
    draw(line, margin, y, 22);
    y -= 29;
  }
  if (proposal) {
    const identity = [
      [uiText("Propuesta"), proposal.label],
      [uiText("Estudio"), proposal.studio],
      [uiText("Revisión"), proposal.revision.slice(0, 12)],
    ];
    for (const [label, value] of identity)
      for (const line of wrap(label + " · " + value, width - 2 * margin, 10)) {
        draw(line, margin, y);
        y -= 15;
      }
    y -= 5;
  }
  draw(
    [
      data.settings.reference,
      new Date().toLocaleDateString(currentLocale()),
      data.settings.currency,
    ]
      .filter(Boolean)
      .join("  |  "),
    margin,
    y,
    9,
    muted,
  );
  y -= 26;
  if (image.length) {
    const png = await pdf.embedPng(image),
      scale = Math.min((width - margin * 2) / png.width, 230 / png.height),
      imageHeight = png.height * scale;
    page.drawImage(png, {
      x: margin,
      y: y - imageHeight,
      width: png.width * scale,
      height: imageHeight,
    });
    y -= imageHeight + 24;
  }
  draw(
    uiText("Superficie de estancias: {0} m²", [data.floor.toFixed(2)]),
    margin,
    y,
    10,
  );
  y -= 23;
  const header = () => {
    page.drawRectangle({
      x: margin,
      y: y - 6,
      width: width - margin * 2,
      height: 23,
      color: rgb(0.91, 0.94, 0.91),
    });
    draw(uiText("Concepto / referencia"), margin + 7, y, 9);
    draw(uiText("Cantidad"), 322, y, 9);
    draw(uiText("Precio"), 407, y, 9);
    draw(uiText("Importe"), 487, y, 9);
    y -= 30;
  };
  header();
  const money = (n: number) =>
    n.toLocaleString(currentLocale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  for (const row of data.lines) {
    const description = [
        row.name,
        row.roomName,
        row.sku && `Ref. ${row.sku}`,
        row.manufacturer,
      ]
        .filter(Boolean)
        .join(" · "),
      lines = wrap(description, 265, 9),
      h = Math.max(28, lines.length * 13 + 13);
    if (y - h < 60) {
      next();
      header();
    }
    for (const [i, line] of lines.entries())
      draw(line, margin + 5, y - i * 13, 9);
    draw(
      uiText("{0} {1}", [
        row.kind === "supply" ? String(Number(row.quantity.toFixed(3))) : row.quantity.toFixed(row.unit === "ud" ? 0 : 2),
        row.unit,
      ]),
      322,
      y,
      9,
    );
    draw(
      row.price === null ? uiText("Sin precio") : money(row.price),
      404,
      y,
      9,
    );
    draw(row.total === null ? "—" : money(row.total), 485, y, 9);
    y -= h;
    page.drawLine({
      start: { x: margin, y: y + 12 },
      end: { x: width - margin, y: y + 12 },
      color: rgb(0.82, 0.86, 0.83),
      thickness: 0.5,
    });
  }
  if (!data.lines.length) {
    draw(
      uiText("No hay conceptos con ficha comercial o tarifas de superficie."),
      margin,
      y,
      10,
      muted,
    );
    y -= 28;
  }
  roomFor(110);
  y -= 15;
  draw(
    uiText("Subtotal: {0} {1}", [money(data.subtotal), data.settings.currency]),
    325,
    y,
    11,
  );
  y -= 22;
  draw(
    uiText("Impuestos ({0}%): {1} {2}", [
      data.settings.tax,
      money(data.tax),
      data.settings.currency,
    ]),
    325,
    y,
    10,
  );
  y -= 25;
  draw(
    uiText("Total: {0} {1}", [money(data.total), data.settings.currency]),
    325,
    y,
    14,
    accent,
  );
  y -= 30;
  const notes = [
    data.unpriced
      ? uiText("Partidas sin precio excluidas del total: {0}", [data.unpriced])
      : "",
    data.settings.wallRate > 0
      ? "Superficie de pared orientativa y bruta; revisar huecos y encuentros antes de contratar."
      : "",
    data.settings.notes,
  ]
    .filter(Boolean)
    .join("\n");
  for (const paragraph of notes.split("\n"))
    for (const line of wrap(paragraph, width - margin * 2, 9)) {
      roomFor(17);
      draw(line, margin, y, 9, muted);
      y -= 14;
    }
  const pages = pdf.getPages();
  for (const [i, p] of pages.entries())
    p.drawText(`${i + 1} / ${pages.length}`, {
      x: width - margin - 35,
      y: 27,
      size: 8,
      font,
      color: muted,
    });
  return pdf.save();
}
