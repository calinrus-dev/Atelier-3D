import { expect, it } from "vitest";
import { Group, Mesh, BoxGeometry, MeshStandardMaterial, Matrix4 } from "three";
import { newProject } from "../packages/document";
import {
  bindSource,
  makeSourceUnique,
  sourceInstances,
} from "../packages/document/sources";
import { duplicateNodes } from "../packages/document/selection";
import { AssetCache, importNodes, disposeSource } from "../packages/scene-core";
import {
  prepareReimport,
  applyReimport,
} from "../packages/scene-core/reimport";
const oldHash = "a".repeat(64),
  nextHash = "b".repeat(64);
function model(changed = false, stable = true) {
  const root = new Group();
  root.name = "Modelo";
  root.userData.atelierPath = "";
  if (stable) root.userData.atelierSourceId = "source-root";
  for (let i = 0; i < (changed ? 3 : 2); i++) {
    const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
    mesh.name = i === 0 ? "Mesa" : "Silla";
    mesh.userData.atelierPath = String(i);
    if (stable) mesh.userData.atelierSourceId = `source-${i}`;
    mesh.position.x = i + (changed && i === 0 ? 2 : 0);
    root.add(mesh);
  }
  return root;
}
function fixture(stable = true) {
  const old = model(false, stable),
    next = model(true, stable),
    doc = newProject();
  doc.nodes = importNodes(old, oldHash);
  bindSource(doc.nodes, "muebles.glb");
  doc.resources[oldHash] = { name: "muebles.glb", bytes: 10 };
  const root = doc.nodes[0],
    cache = new AssetCache(async () => new ArrayBuffer(0));
  cache.get = async (hash) => ({
    root: hash === oldHash ? old : next,
    warnings: [],
  });
  return {
    doc,
    root,
    cache,
    release: () => {
      disposeSource(old);
      disposeSource(next);
    },
  };
}
it("three-way reimport retains identity, local overrides and independent instance placement", async () => {
  const { doc, root, cache, release } = fixture();
  try {
    const chair = doc.nodes[1];
    chair.matrix[12] = 7;
    chair.materials[0] = { color: "#ff0000" };
    root.matrix[12] = 10;
    const [copyId] = duplicateNodes(doc, [root.id], {
      [root.id]: new Matrix4().makeTranslation(20, 0, 0).toArray(),
    });
    doc.options = [
      {
        id: "finish",
        label: "Acabado",
        nodeId: chair.id,
        slot: 0,
        kind: "color",
        values: [
          { id: "red", label: "Rojo", color: "#ff0000" },
          { id: "blue", label: "Azul", color: "#0000ff" },
        ],
        initial: "red",
        published: true,
      },
    ];
    doc.selections.finish = "blue";
    const p = await prepareReimport(
      doc,
      root.id,
      nextHash,
      "nuevo.glb",
      cache,
      true,
    );
    expect(p.ambiguous).toBe(false);
    expect(p.added).toHaveLength(1);
    expect(p.conflicts).toHaveLength(2);
    expect(() =>
      applyReimport(
        doc,
        p,
        {},
        { acceptPaths: false, removeMissing: false, bytes: 20 },
      ),
    ).toThrow(/Resuelve/);
    const next = applyReimport(
      doc,
      p,
      Object.fromEntries(p.conflicts.map((c) => [c.id, "local"])),
      { acceptPaths: false, removeMissing: false, bytes: 20 },
    );
    expect(next.nodes.find((n) => n.id === chair.id)?.matrix[12]).toBe(7);
    expect(next.nodes.find((n) => n.id === chair.id)?.materials[0].color).toBe(
      "#ff0000",
    );
    expect(next.nodes.find((n) => n.id === root.id)?.matrix[12]).toBe(10);
    expect(next.nodes.find((n) => n.id === copyId)?.matrix[12]).toBe(20);
    expect(next.options[0].nodeId).toBe(chair.id);
    expect(next.selections.finish).toBe("blue");
    expect(next.nodes.filter((n) => n.asset === nextHash)).toHaveLength(8);
    expect(doc.nodes).toHaveLength(6);
  } finally {
    release();
  }
});
it("unstable hierarchy requires explicit review and stale revisions cannot be applied", async () => {
  const { doc, root, cache, release } = fixture(false);
  try {
    const p = await prepareReimport(
      doc,
      root.id,
      nextHash,
      "nuevo.glb",
      cache,
      false,
    );
    expect(p.ambiguous).toBe(true);
    expect(() =>
      applyReimport(
        doc,
        p,
        {},
        { acceptPaths: false, removeMissing: false, bytes: 20 },
      ),
    ).toThrow(/jerarquía/);
    expect(
      applyReimport(
        doc,
        p,
        {},
        { acceptPaths: true, removeMissing: false, bytes: 20 },
      ).nodes,
    ).toHaveLength(4);
    doc.name = "Cambio";
    expect(() =>
      applyReimport(
        doc,
        p,
        {},
        { acceptPaths: true, removeMissing: false, bytes: 20 },
      ),
    ).toThrow(/cambió/);
  } finally {
    release();
  }
});
it("updating only one linked instance makes it unique", async () => {
  const { doc, root, cache, release } = fixture();
  try {
    duplicateNodes(doc, [root.id]);
    const p = await prepareReimport(
      doc,
      root.id,
      nextHash,
      "nuevo.glb",
      cache,
      false,
    );
    const next = applyReimport(
      doc,
      p,
      {},
      { acceptPaths: false, removeMissing: false, bytes: 20 },
    );
    expect(
      sourceInstances(
        next,
        next.nodes.find((n) => n.id === root.id)!,
      ),
    ).toHaveLength(1);
    expect(next.nodes.filter((n) => n.asset === oldHash)).toHaveLength(3);
    const before = next.nodes[0].sourceBinding!.definitionId;
    makeSourceUnique(next, root.id);
    expect(next.nodes[0].sourceBinding!.definitionId).not.toBe(before);
  } finally {
    release();
  }
});
