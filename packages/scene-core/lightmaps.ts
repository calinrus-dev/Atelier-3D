import {
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  type Object3D,
  type BufferGeometry,
} from "three";
import { bakeRevision } from "../document/bake";
import type { Project } from "../document";
import type { AssetCache } from "./index";

export async function attachLightmaps(
  doc: Project,
  cache: AssetCache,
  map: Map<string, Object3D>,
  owned: BufferGeometry[],
) {
  if (!doc.bake || doc.bake.revision !== (await bakeRevision(doc)))
    return false;
  const source = (await cache.get(doc.bake.asset)).root;
  source.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const target = map.get(o.userData.lightmapTarget);
    const material = Array.isArray(o.material) ? o.material[0] : o.material;
    const range = Number(o.userData.lightmapRange);
    if (
      !(target instanceof Mesh) ||
      !(material instanceof MeshStandardMaterial) ||
      !material.map ||
      !o.geometry.getAttribute("uv2") ||
      !Number.isFinite(range) ||
      range <= 0 ||
      range > 100000
    )
      return;
    target.geometry = o.geometry.clone();
    owned.push(target.geometry);
    material.map.colorSpace = NoColorSpace;
    material.map.channel = 2;
    for (const m of Array.isArray(target.material)
      ? target.material
      : [target.material])
      if (m instanceof MeshStandardMaterial) {
        m.lightMap = material.map;
        m.lightMapIntensity = range;
        m.needsUpdate = true;
      }
  });
  return true;
}
