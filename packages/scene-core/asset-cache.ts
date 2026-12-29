import {
  BufferGeometry,
  Line,
  Mesh,
  Points,
  Texture,
  type Group,
  type Material,
  type Object3D,
} from "three";
import { loadGLB } from "./index";

export type Resolver = (hash: string) => Promise<ArrayBuffer>;
export interface LoadedAsset {
  root: Group;
  warnings: string[];
}
/** Keeps a few furnished homes warm while leaving most of a 2 GB GPU free. */
const DEFAULT_BUDGET_BYTES = 512 * 1024 * 1024;

interface Entry {
  loading: Promise<LoadedAsset>;
  /** Set once loaded: a pending entry owns nothing to evict. */
  root?: Object3D;
  bytes: number;
}

/** Shared source models by hash. Built scenes hold them through a lease; what no
 * scene holds stays for reuse until the budget is exceeded, then the least
 * recently used goes first. Live scenes may exceed the budget on their own. */
export class AssetCache {
  /** Insertion order is recency: `get` moves an entry to the end. */
  private entries = new Map<string, Entry>();
  private holders = new Map<string, number>();
  constructor(
    public resolve: Resolver,
    private budgetBytes = DEFAULT_BUDGET_BYTES,
  ) {}
  get(hash: string): Promise<LoadedAsset> {
    const known = this.entries.get(hash);
    if (known) {
      this.entries.delete(hash);
      this.entries.set(hash, known);
      return known.loading;
    }
    const entry: Entry = {
      loading: this.resolve(hash).then(loadGLB),
      bytes: 0,
    };
    this.entries.set(hash, entry);
    entry.loading.then(
      ({ root }) => {
        entry.root = root;
        entry.bytes = sourceBytes(root);
        this.trim(hash);
      },
      () => {
        if (this.entries.get(hash) === entry) this.entries.delete(hash);
      },
    );
    return entry.loading;
  }
  /** One per built scene. Holding a hash twice or releasing twice counts once. */
  lease() {
    const held = new Set<string>();
    let released = false;
    return {
      hold: (hash: string) => {
        if (released || held.has(hash)) return;
        held.add(hash);
        this.holders.set(hash, (this.holders.get(hash) ?? 0) + 1);
      },
      release: () => {
        if (released) return;
        released = true;
        for (const hash of held) {
          const others = this.holders.get(hash)! - 1;
          if (others) this.holders.set(hash, others);
          else this.holders.delete(hash);
        }
        this.trim();
      },
    };
  }
  /** `arriving` was just loaded and its caller has not received it yet. */
  private trim(arriving?: string) {
    let total = 0;
    for (const { bytes } of this.entries.values()) total += bytes;
    for (const [hash, { root, bytes }] of this.entries) {
      if (total <= this.budgetBytes) return;
      if (!root || hash === arriving || this.holders.has(hash)) continue;
      this.entries.delete(hash);
      disposeSource(root);
      total -= bytes;
    }
  }
  /** Teardown of the whole cache, held models included. */
  async dispose() {
    const loading = [...this.entries.values()].map((e) => e.loading);
    this.entries.clear();
    // Failed loads own no GPU resources.
    for (const result of await Promise.allSettled(loading))
      if (result.status === "fulfilled") disposeSource(result.value.root);
  }
}

function sourceResources(root: Object3D) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  root.traverse((n) => {
    if (!(n instanceof Mesh || n instanceof Line || n instanceof Points))
      return;
    geometries.add(n.geometry);
    for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
      materials.add(m);
      for (const value of Object.values(m))
        if (value instanceof Texture) textures.add(value);
    }
  });
  return { geometries, materials, textures };
}
/** GPU estimate: vertex data plus RGBA8 textures with their mipmaps. */
function sourceBytes(root: Object3D) {
  const { geometries, textures } = sourceResources(root);
  const arrays = new Set<ArrayBufferView>();
  for (const { attributes, index } of geometries) {
    if (index) arrays.add(index.array);
    for (const a of Object.values(attributes))
      arrays.add("data" in a ? a.data.array : a.array);
  }
  let bytes = 0;
  for (const array of arrays) bytes += array.byteLength;
  for (const source of new Set([...textures].map((t) => t.source))) {
    const image = source.data as { width?: number; height?: number } | null;
    bytes += ((image?.width ?? 0) * (image?.height ?? 0) * 16) / 3;
  }
  return bytes;
}
export function disposeSource(root: Object3D) {
  const { geometries, materials, textures } = sourceResources(root);
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}
