import { describe, expect, it } from "vitest";
import { Matrix4, Mesh } from "three";
import { AssetCache, buildScene } from "../packages/scene-core";
import { newProject } from "../packages/document";

const TRIANGLES = 100;
/** Position data of one fixture model: the unit the budgets below count in. */
const MODEL_BYTES = TRIANGLES * 3 * 12;
const [A, B, C] = ["a", "b", "c"].map((c) => c.repeat(64));

/** Smallest valid GLB: one mesh with TRIANGLES copies of the same triangle. */
function model() {
  const json = JSON.stringify({
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: TRIANGLES * 3,
        type: "VEC3",
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: MODEL_BYTES }],
    buffers: [{ byteLength: MODEL_BYTES }],
  });
  const text = new TextEncoder().encode(
    json.padEnd(Math.ceil(json.length / 4) * 4),
  );
  const buffer = new ArrayBuffer(28 + text.length + MODEL_BYTES);
  const view = new DataView(buffer);
  [0x46546c67, 2, buffer.byteLength, text.length, 0x4e4f534a].forEach((v, i) =>
    view.setUint32(i * 4, v, true),
  );
  new Uint8Array(buffer).set(text, 20);
  view.setUint32(20 + text.length, MODEL_BYTES, true);
  view.setUint32(24 + text.length, 0x004e4942, true);
  const triangle = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  for (let i = 0; i < TRIANGLES * 9; i++)
    view.setFloat32(28 + text.length + i * 4, triangle[i % 9], true);
  return buffer;
}

function project(...assets: string[]) {
  const doc = newProject();
  doc.nodes = assets.map((asset, i) => ({
    id: `node-${i}`,
    parentId: null,
    name: `node-${i}`,
    asset,
    path: "0",
    matrix: new Matrix4().toArray(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
  }));
  return doc;
}

/** Records every request and every released model. */
function harness(budgetInModels: number) {
  const requests: string[] = [];
  const released: string[] = [];
  const cache = new AssetCache(async (hash) => {
    requests.push(hash);
    return model();
  }, budgetInModels * MODEL_BYTES);
  const open = async (...assets: string[]) => {
    const built = await buildScene(project(...assets), cache);
    const geometries = assets.map((asset, i) => {
      const { geometry } = built.map.get(`node-${i}`) as Mesh;
      if (!watched.has(geometry)) {
        watched.add(geometry);
        geometry.addEventListener("dispose", () => released.push(asset));
      }
      return geometry;
    });
    return { ...built, geometries };
  };
  const watched = new Set<Mesh["geometry"]>();
  return { cache, open, requests, released };
}

describe("asset cache lifecycle", () => {
  it("retries a load that failed", async () => {
    let calls = 0;
    const cache = new AssetCache(async () => {
      if (++calls === 1) throw Error("offline");
      return model();
    });
    await expect(cache.get(A)).rejects.toThrow("offline");
    const { root } = await cache.get(A);
    expect(root.children).toHaveLength(1);
    expect(calls).toBe(2);
  });

  it("shares one attempt between concurrent callers, also when it fails", async () => {
    let calls = 0;
    const cache = new AssetCache(async () => {
      calls++;
      throw Error("offline");
    });
    const both = await Promise.allSettled([cache.get(A), cache.get(A)]);
    expect(both.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(calls).toBe(1);
  });

  it("stays within budget when switching A, B and back to A", async () => {
    const { open, requests, released } = harness(1);
    const a = await open(A);
    const b = await open(B);
    a.dispose();
    expect(released).toEqual([A]);
    const again = await open(A);
    b.dispose();
    expect(released).toEqual([A, B]);
    expect(requests).toEqual([A, B, A]);
    again.dispose();
    expect(released).toEqual([A, B]);
  });

  it("evicts the least recently used model first", async () => {
    const { open, requests, released } = harness(2);
    (await open(A)).dispose();
    (await open(B)).dispose();
    (await open(A)).dispose();
    (await open(C)).dispose();
    expect(released).toEqual([B]);
    (await open(A)).dispose();
    expect(requests).toEqual([A, B, C]);
  });

  it("never evicts what a live scene uses, even over budget", async () => {
    const { open, released } = harness(0);
    const viewport = await open(A, B);
    const photo = await open(A);
    expect(photo.geometries[0]).toBe(viewport.geometries[0]);
    viewport.dispose();
    expect(released).toEqual([B]);
    photo.dispose();
    expect(released).toEqual([B, A]);
  });

  it("counts a scene once however often it is disposed", async () => {
    const { open, released } = harness(0);
    const viewport = await open(A);
    const comparison = await open(A);
    comparison.dispose();
    comparison.dispose();
    (await open(B)).dispose();
    expect(released).toEqual([B]);
    viewport.dispose();
    expect(released).toEqual([B, A]);
  });

  it("releases the models of a scene that failed to build", async () => {
    const { cache, open, released } = harness(0);
    const { root } = await cache.get(A);
    const { geometry } = root.children[0] as Mesh;
    geometry.addEventListener("dispose", () => released.push(A));
    const doc = project(A);
    doc.nodes[0].path = "9";
    await expect(buildScene(doc, cache)).rejects.toThrow();
    expect(released).toEqual([A]);
    (await open(A)).dispose();
    expect(released).toEqual([A, A]);
  });

  it("disposes every model, including one still loading", async () => {
    const { cache, open, released } = harness(4);
    await open(A);
    const loading = cache.get(B).then(({ root }) => {
      const { geometry } = root.children[0] as Mesh;
      geometry.addEventListener("dispose", () => released.push(B));
    });
    await cache.dispose();
    await loading;
    expect(released).toEqual([A, B]);
    await cache.dispose();
    expect(released).toEqual([A, B]);
  });
});
