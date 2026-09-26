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
    pngBytes = 0;
  try {
    const signal = new AbortController().signal;
    await photo.prepare(signal, () => {});
    await photo.refine(0.1, signal, () => {});
    samples = photo.samples;
    await photo.refine(0.1, signal, () => {});
    refined = photo.samples;
    pngBytes = (await photo.png()).byteLength;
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
  return { samples, refined, pngBytes, aborted };
}
