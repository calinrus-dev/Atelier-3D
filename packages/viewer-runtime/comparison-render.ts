import { t as uiText } from "../i18n";
import type { CameraState, Project } from "../document";
import { buildScene, type AssetCache } from "../scene-core";
import { ImageRenderer } from "./render";
export type ComparisonCapture = {
  left: Project;
  right: Project;
  leftLabel: string;
  rightLabel: string;
  camera: CameraState;
  split: number;
  cutaway: boolean;
};
export async function renderComparison(
  capture: ComparisonCapture,
  cache: AssetCache,
  width = 1920,
  height = 1080,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height + 60;
  const ctx = canvas.getContext("2d")!;
  const cut = Math.round(
    (width * Math.max(0, Math.min(100, capture.split))) / 100,
  );
  for (const [index, doc] of [capture.left, capture.right].entries()) {
    const built = await buildScene(doc, cache);
    let renderer: ImageRenderer | undefined;
    try {
      renderer = new ImageRenderer(built.group, width, height, false, {
        ...(doc.lighting ?? { background: "auto", exposure: 0.9 }),
        cutaway: capture.cutaway,
      });
      await renderer.warm(capture.camera);
      ctx.save();
      ctx.beginPath();
      ctx.rect(index ? cut : 0, 0, index ? width - cut : cut, height);
      ctx.clip();
      ctx.drawImage(renderer.draw(capture.camera), 0, 0);
      ctx.restore();
    } finally {
      renderer?.dispose();
      built.dispose();
    }
  }
  ctx.fillStyle = "#202831";
  ctx.fillRect(0, height, width, 60);
  ctx.fillStyle = "#edf0f2";
  ctx.font = "24px system-ui";
  ctx.textBaseline = "middle";
  ctx.fillText(capture.leftLabel, 24, height + 30, width / 2 - 48);
  ctx.textAlign = "right";
  ctx.fillText(capture.rightLabel, width - 24, height + 30, width / 2 - 48);
  ctx.strokeStyle = "#eef0f2";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cut, 0);
  ctx.lineTo(cut, height);
  ctx.stroke();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b
          ? resolve(b)
          : reject(Error(uiText("No se pudo componer la comparación"))),
      "image/png",
    ),
  );
  return new Uint8Array(await blob.arrayBuffer());
}
export async function comparisonPDF(png: Uint8Array, title: string) {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator("Atelier 3D");
  const image = await pdf.embedPng(png),
    page = pdf.addPage([841.89, 595.28]);
  const scale = Math.min(793.89 / image.width, 547.28 / image.height);
  page.drawImage(image, {
    x: (841.89 - image.width * scale) / 2,
    y: (595.28 - image.height * scale) / 2,
    width: image.width * scale,
    height: image.height * scale,
  });
  return pdf.save();
}
