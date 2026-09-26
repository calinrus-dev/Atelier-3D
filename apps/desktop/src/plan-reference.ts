import { t as uiText } from "../../../packages/i18n";
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  CanvasTexture,
  SRGBColorSpace,
  DoubleSide,
} from "three";
import {
  exportGLB,
  importNodes,
  loadGLB,
  disposeSource,
} from "../../../packages/scene-core";
import { storeAsset } from "./backend";

export async function planReference(
  image: { url: string; width: number; height: number },
  scale: number,
  referenceMetres = 1,
) {
  const width = image.width * scale,
    depth = image.height * scale;
  if (![width, depth].every((n) => Number.isFinite(n) && n > 0 && n <= 200))
    throw Error(
      uiText(
        "Revisa la calibración: el plano de referencia admite hasta 200 m por lado.",
      ),
    );
  const bitmap = await createImageBitmap(await (await fetch(image.url)).blob());
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const geometry = new PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    material = new MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.65,
      side: DoubleSide,
      depthWrite: false,
    });
  const group = new Group(),
    mesh = new Mesh(geometry, material);
  group.name = "Plano de referencia";
  mesh.name = "Plano";
  group.add(mesh);
  group.position.y = 0.006;
  try {
    const bytes = await exportGLB(group),
      hash = await storeAsset(bytes),
      loaded = await loadGLB(bytes);
    const nodes = importNodes(loaded.root, hash);
    disposeSource(loaded.root);
    for (const n of nodes) {
      n.published = false;
      n.locked = true;
      n.surfaceRole = "floor";
      n.referenceImage = true;
      n.geometryBaked = true;
      n.visible = true;
      if (!n.parentId)
        n.referenceSettings = {
          widthPixels: image.width,
          heightPixels: image.height,
          metresPerPixel: scale,
          referenceMetres,
          opacity: 0.65,
        };
    }
    return {
      nodes,
      resources: {
        [hash]: {
          name: uiText("Plano de referencia.glb"),
          bytes: bytes.byteLength,
        },
      },
    };
  } finally {
    texture.dispose();
    material.dispose();
    geometry.dispose();
  }
}
