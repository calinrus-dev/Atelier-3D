import { Mesh, MeshPhysicalMaterial, MeshStandardMaterial } from "three";
import { newProject, validateProject } from "../packages/document";
import { setMaterialFinish } from "../packages/document/material-commands";
import { publication } from "../packages/export-core";
import { createPublicationCache } from "../packages/export-core/publication-cache";
import {
  AssetCache,
  buildScene,
  importNodes,
  nodeAt,
  sha256,
} from "../packages/scene-core";
import { convertIFC } from "../packages/scene-core/ifc";
import { packMedia } from "../packages/scene-core/media-resource";

export async function inspectIFCFinish(ifc: string) {
  const glb = await convertIFC(
    new TextEncoder().encode(ifc).buffer,
    "Muro IFC",
  );
  const wallHash = await sha256(glb);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 4;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#d0ad93";
  ctx.fillRect(0, 0, 4, 4);
  const png = await new Promise<Blob>((resolve) =>
    canvas.toBlob((blob) => resolve(blob!)),
  );
  const map = packMedia(await png.arrayBuffer(), "image/png"),
    mapHash = await sha256(map);
  const cache = new AssetCache(async (hash) => {
    if (hash === wallHash) return glb;
    if (hash === mapHash) return map;
    throw Error("Recurso de prueba desconocido");
  });
  try {
    const source = (await cache.get(wallHash)).root;
    const doc = newProject("Acabado del muro");
    doc.nodes = importNodes(source, wallHash);
    doc.resources[wallHash] = { name: "muro.glb", bytes: glb.byteLength };
    doc.resources[mapHash] = { name: "muestra.png", bytes: map.byteLength };
    const node = doc.nodes.find((n) => nodeAt(source, n.path) instanceof Mesh)!;
    const original = nodeAt(source, node.path) as Mesh;
    node.commercial = { sku: "COSTE-PRIVADO-NODO" };
    original.geometry.userData.supply = { sku: "COSTE-PRIVADO-GEOMETRIA" };
    const originalMaterial = Array.isArray(original.material)
      ? original.material[0]
      : original.material;
    originalMaterial.userData.commercial = { sku: "COSTE-PRIVADO-GLB" };
    const tiledInstance = importNodes(source, wallHash);
    doc.nodes.push(...tiledInstance);
    const tile = tiledInstance.find(
      (n) => nodeAt(source, n.path) instanceof Mesh,
    )!;
    setMaterialFinish(
      doc,
      tile.id,
      0,
      {
        surface: "tiles",
        tileSize: 0.512,
        groutMillimetres: 6,
        supply: {
          sku: "COSTE-PRIVADO-SUPERFICIE",
          manufacturer: "Taller",
          unit: "m²",
          quantity: 3.125,
          unitPrice: 12.64,
        },
      },
      "surface",
    );
    setMaterialFinish(
      doc,
      node.id,
      0,
      {
        maps: { color: mapHash },
        tileSize: 0.25,
        rotation: 30,
        anisotropy: 0.8,
        anisotropyRotationDegrees: 45,
        sheenColor: "#bca595",
        sheenRoughness: 0.65,
      },
      "surface",
    );
    const reopened = validateProject(JSON.parse(JSON.stringify(doc)));
    const output = await publication(reopened, cache);
    const published = await createPublicationCache(output);
    try {
      const read = async (scene: typeof doc, assets: AssetCache) => {
        const built = await buildScene(scene, assets);
        try {
          const mesh = built.map.get(node.id) as Mesh;
          if (!(mesh.material instanceof MeshPhysicalMaterial))
            throw Error("Falta el material físico");
          const m = mesh.material;
          const tiled = built.map.get(tile.id) as Mesh;
          if (
            !(tiled.material instanceof MeshStandardMaterial) ||
            !tiled.material.map
          )
            throw Error("Falta el mapa de baldosa");
          const image = tiled.material.map.image;
          if (!(
            image instanceof HTMLCanvasElement ||
            image instanceof ImageBitmap ||
            image instanceof HTMLImageElement
          ))
            throw Error("Falta la imagen de color de la baldosa");
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = image.width;
          const context = canvas.getContext("2d")!;
          context.drawImage(image, 0, 0);
          const row = context.getImageData(0, 32, canvas.width, 1).data;
          let groutColumns = 0;
          for (let x = 0; x < canvas.width; x++)
            if (row[x * 4] < 160) groutColumns++;
          return {
            groutColumns,
            uv: mesh.geometry.hasAttribute("uv"),
            anisotropy: m.anisotropy,
            angle: m.anisotropyRotation,
            sheen: m.sheen,
            tint: m.sheenColor.getHexString(),
            roughness: m.sheenRoughness,
            repeat: m.map?.repeat.toArray(),
            rotation: m.map?.rotation,
          };
        } finally {
          built.dispose();
        }
      };
      return {
        editor: await read(reopened, cache),
        published: await read(output.manifest.scene, published),
        originalUV: original.geometry.hasAttribute("uv"),
        originalCommercial: originalMaterial.userData.commercial.sku,
        publishedCommercial: (
          JSON.stringify(output.manifest) +
          new TextDecoder().decode(output.bytes)
        ).includes("COSTE-PRIVADO"),
      };
    } finally {
      await published.dispose();
    }
  } finally {
    await cache.dispose();
  }
}
