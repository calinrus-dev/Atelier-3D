import { t as uiText } from "../../../packages/i18n";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export async function readPlanImage(file: File, pageNumber = 1) {
  if (file.size > 25 * 1024 * 1024)
    throw Error(uiText("El plano supera 25 MB."));
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const task = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      useSystemFonts: true,
    });
    try {
      const pdf = await task.promise;
      if (
        !Number.isInteger(pageNumber) ||
        pageNumber < 1 ||
        pageNumber > pdf.numPages
      )
        throw Error(uiText("Página fuera del PDF."));
      const page = await pdf.getPage(pageNumber),
        base = page.getViewport({ scale: 1 });
      const scale = Math.min(
        3,
        4096 / Math.max(base.width, base.height),
        Math.sqrt(16000000 / (base.width * base.height)),
      );
      const viewport = page.getViewport({ scale }),
        canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) =>
            b
              ? resolve(b)
              : reject(Error(uiText("No se pudo leer esta página."))),
          "image/png",
        ),
      );
      return {
        blob,
        width: canvas.width,
        height: canvas.height,
        pages: pdf.numPages,
      };
    } finally {
      await task.destroy();
    }
  }
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 16000000)
      throw Error(uiText("La imagen supera 16 megapíxeles."));
    return {
      blob: file as Blob,
      width: bitmap.width,
      height: bitmap.height,
      pages: 1,
    };
  } finally {
    bitmap.close();
  }
}
