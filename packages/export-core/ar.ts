import { t as uiText } from "../i18n";
import { Box3, Vector3 } from "three";
import type { Project } from "../document";
import {
  AssetCache,
  buildScene,
  extractWorld,
  exportGLB,
  sha256,
} from "../scene-core";
export interface ARModel {
  id: string;
  name: string;
  glb: string;
  usdz: string;
  dimensions: [number, number, number];
}
export async function exportARObjects(
  doc: Project,
  cache: AssetCache,
  ids: string[],
) {
  if (ids.length > 20)
    throw Error(
      uiText("La publicación AR admite hasta 20 piezas por exportación."),
    );
  const built = await buildScene(doc, cache),
    files: Record<string, ArrayBuffer> = {},
    models: ARModel[] = [];
  const { USDZExporter } =
    await import("three/examples/jsm/exporters/USDZExporter.js");
  try {
    for (const id of [...new Set(ids)]) {
      const node = doc.nodes.find((n) => n.id === id);
      if (
        !node ||
        !node.published ||
        node.surfaceRole ||
        node.roomConfig ||
        (node.support && node.support !== "floor")
      )
        throw Error(
          uiText(
            "Selecciona piezas publicadas que se apoyen en el suelo para AR.",
          ),
        );
      const object = extractWorld(built.group, new Set([id]));
      const bounds = new Box3().setFromObject(object),
        size = bounds.getSize(new Vector3());
      if (
        bounds.isEmpty() ||
        size.length() > 15 ||
        Math.min(...size.toArray()) <= 0
      )
        throw Error(
          uiText("Revisa las dimensiones de {0} antes de publicar en AR.", [
            node.name,
          ]),
        );
      const center = bounds.getCenter(new Vector3());
      object.position.set(-center.x, -bounds.min.y, -center.z);
      object.updateMatrixWorld(true);
      const glb = await exportGLB(object, true),
        hash = await sha256(glb);
      const usdz = await new USDZExporter().parseAsync(object, {
        onlyVisible: true,
        quickLookCompatible: true,
        maxTextureSize: 1024,
      });
      files[`ar/${hash}.glb`] = glb;
      files[`ar/${hash}.usdz`] = usdz.buffer.slice(
        usdz.byteOffset,
        usdz.byteOffset + usdz.byteLength,
      );
      models.push({
        id,
        name: node.name,
        dimensions: size.toArray(),
        glb: `ar/${hash}.glb`,
        usdz: `ar/${hash}.usdz`,
      });
    }
    return { models, files };
  } finally {
    built.dispose();
  }
}
