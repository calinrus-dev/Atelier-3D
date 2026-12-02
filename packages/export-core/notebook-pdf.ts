import { documentText } from "./notebook-text";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import type { NotebookEntry } from "../document/notebook";
import { t } from "../i18n";

export async function notebookPDF(
  projectName: string,
  entry: NotebookEntry,
  fontBytes: ArrayBuffer,
) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(fontBytes, {
    subset: fontBytes.byteLength < 5_000_000,
  });
  pdf.setTitle(entry.title || projectName);
  pdf.setAuthor(entry.studio || projectName);
  const [width, height] =
    entry.paper === "Letter" ? [612, 792] : [595.28, 841.89];
  const margin = 48,
    lineWidth = width - 2 * margin;
  const hex = entry.accent ?? "#416455";
  const accent = rgb(
    ...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
      number,
      number,
      number,
    ]),
  );
  const ink = rgb(0.13, 0.15, 0.15);
  let page = pdf.addPage([width, height]),
    y = height - margin;
  function room(step: number) {
    if (y - step >= margin + 18) return;
    page = pdf.addPage([width, height]);
    y = height - margin;
  }
  function line(str: string, size: number, color = ink) {
    room(size * 1.5);
    page.drawText(str, { x: margin, y: y - size, font, size, color });
    y -= size * 1.5;
  }
  function paragraph(str: string, size: number, color = ink) {
    let buffer = "";
    for (const word of documentText(str).split(/\s+/u)) {
      const next = buffer ? buffer + " " + word : word;
      if (font.widthOfTextAtSize(next, size) <= lineWidth) {
        buffer = next;
        continue;
      }
      if (buffer) {
        line(buffer, size, color);
        buffer = "";
      }
      if (font.widthOfTextAtSize(word, size) <= lineWidth) {
        buffer = word;
        continue;
      }
      for (const char of word) {
        if (font.widthOfTextAtSize(buffer + char, size) > lineWidth && buffer) {
          line(buffer, size, color);
          buffer = "";
        }
        buffer += char;
      }
    }
    line(buffer, size, color);
  }
  paragraph(entry.studio || projectName, 11, accent);
  y -= 8;
  paragraph(entry.title || t("Sin título"), 22);
  if (entry.recipient) paragraph(t("Para {0}", [entry.recipient]), 10);
  if (entry.studio) paragraph(projectName, 10);
  y -= 8;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1.5,
    color: accent,
  });
  y -= 14;
  for (const text of entry.body.replaceAll("\r\n", "\n").split("\n"))
    paragraph(text || " ", 11);
  const pages = pdf.getPages();
  for (const [index, sheet] of pages.entries())
    sheet.drawText(`${index + 1} / ${pages.length}`, {
      x: margin,
      y: 26,
      font,
      size: 9,
      color: accent,
    });
  return pdf.save();
}
