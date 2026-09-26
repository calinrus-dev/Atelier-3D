import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { PhotoRenderer } from "../packages/viewer-runtime/photo";
import { newProject } from "../packages/document";
import { fitCamera } from "../packages/viewer-runtime/render";

export async function photoAcceptance() {
  const root = new Group();
  const geometry = new BoxGeometry(1, 1, 1);
  const material = new MeshStandardMaterial({ color: "#bd895b" });
  root.add(new Mesh(geometry, material));
  const doc = newProject("Captura de verificación");
  const make = () =>
    new PhotoRenderer(
      root,
      fitCamera(root),
      { width: 320, height: 180, bounces: 4, textureSize: 256 },
      doc.lighting,
    );
  const photo = make();
  let samples = 0,
    refined = 0,
    pngBytes = 0,
    pngWidth = 0,
    pngHeight = 0,
    distinctColors = 0;
  try {
    const signal = new AbortController().signal;
    await photo.prepare(signal, () => {});
    await photo.refine(0.1, signal, () => {});
    samples = photo.samples;
    await photo.refine(0.1, signal, () => {});
    refined = photo.samples;
    const png = await photo.png();
    pngBytes = png.byteLength;
    const bitmap = await createImageBitmap(
      new Blob([new Uint8Array(png)], { type: "image/png" }),
    );
    pngWidth = bitmap.width;
    pngHeight = bitmap.height;
    const canvas = document.createElement("canvas");
    canvas.width = pngWidth;
    canvas.height = pngHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixels = context.getImageData(0, 0, pngWidth, pngHeight).data;
    const colors = new Set<number>();
    for (let i = 0; i < pixels.length; i += 4)
      colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
    distinctColors = colors.size;
  } finally {
    photo.dispose();
  }
  const cancelled = make(),
    controller = new AbortController();
  let aborted = false;
  try {
    const preparing = cancelled.prepare(controller.signal, () => {});
    // The renderer's first yield finishes before this timer: the worker exists
    // and the cancellation listener is registered before cancellation.
    const handled = preparing.catch((error) => {
      aborted = error.name === "AbortError";
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    await handled;
  } finally {
    cancelled.dispose();
    cancelled.dispose();
    geometry.dispose();
    material.dispose();
  }
  return {
    samples,
    refined,
    pngBytes,
    pngWidth,
    pngHeight,
    distinctColors,
    aborted,
  };
}
