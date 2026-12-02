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
function sourceFixture(old: Group, next: Group, name: string) {
  const doc = newProject();
  doc.nodes = importNodes(old, oldHash);
  bindSource(doc.nodes, name);
  doc.resources[oldHash] = { name, bytes: 10 };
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
function fixture(stable = true) {
  return sourceFixture(
    model(false, stable),
    model(true, stable),
    "muebles.glb",
  );
}

function ifcModel(
  elements: { globalId?: string; expressId: number; parts?: number }[],
) {
  const root = new Group();
  for (const [i, info] of elements.entries()) {
    const group = new Group();
    group.name = "Pared";
    group.userData = {
      GlobalId: info.globalId,
      atelierPath: String(i),
      sourceInfo: { format: "ifc", expressId: info.expressId, type: "IFCWALL" },
    };
    for (let j = 0; j < (info.parts ?? 1); j++) {
      const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
      mesh.name = "Pared";
      mesh.userData.atelierPath = `${i}/${j}`;
      group.add(mesh);
    }
    root.add(group);
  }
  return root;
}

it("keeps the finish on the same IFC wall when its STEP number and tree position change", async () => {
  const a = { globalId: "2YvctVUKr0kugbFTf53O9L", expressId: 18 };
  const b = { globalId: "1YvctVUKr0kugbFTf53O9L", expressId: 19 };
  const { doc, root, cache, release } = sourceFixture(
    ifcModel([a, b]),
    ifcModel([
      { ...b, expressId: 18 },
      { ...a, expressId: 118 },
    ]),
    "piso.ifc",
  );
  try {
    const wall = doc.nodes.find((n) => n.sourceKey === a.globalId)!;
    const part = doc.nodes.find((n) => n.parentId === wall.id)!;
    wall.commercial = { sku: "ORIGINAL" };
    part.materials["0"] = { color: "#bc8954" };
    const plan = await prepareReimport(
      doc,
      root.id,
      nextHash,
      "piso.ifc",
      cache,
      false,
    );
    expect(plan.ambiguous).toBe(false);
    const next = applyReimport(
      doc,
      plan,
      {},
      { acceptPaths: false, removeMissing: true, bytes: 20 },
    );
    expect(next.nodes.find((n) => n.id === wall.id)).toMatchObject({
      path: "1",
      commercial: wall.commercial,
      sourceInfo: { expressId: 118 },
    });
    expect(next.nodes.find((n) => n.id === part.id)).toMatchObject({
      path: "1/0",
      parentId: wall.id,
      materials: part.materials,
    });
  } finally {
    release();
  }
});

it("requires explicit review before migrating an IFC with only a STEP number, even when the path and name match", async () => {
  const globalId = "2YvctVUKr0kugbFTf53O9L";
  const { doc, root, cache, release } = sourceFixture(
    ifcModel([{ expressId: 18 }]),
    ifcModel([{ globalId, expressId: 118 }]),
    "piso.ifc",
  );
  try {
    const wall = doc.nodes.find((n) => n.sourceInfo)!;
    wall.commercial = { sku: "ORIGINAL" };
    const plan = await prepareReimport(
      doc,
      root.id,
      nextHash,
      "piso.ifc",
      cache,
      false,
    );
    expect(plan.ambiguous).toBe(true);
    const settings = { acceptPaths: false, removeMissing: false, bytes: 20 };
    expect(() => applyReimport(doc, plan, {}, settings)).toThrow(/jerarquía/);
    const next = applyReimport(
      doc,
      plan,
      {},
      { ...settings, acceptPaths: true },
    );
    expect(next.nodes.find((n) => n.id === wall.id)).toMatchObject({
      sourceKey: globalId,
      commercial: wall.commercial,
      sourceInfo: { expressId: 118 },
    });
  } finally {
    release();
  }
});

it("asks to review the order of anonymous mesh parts inside a multi-part IFC element", async () => {
  const wall = { globalId: "2YvctVUKr0kugbFTf53O9L", expressId: 18, parts: 2 };
  const { doc, root, cache, release } = sourceFixture(
    ifcModel([wall]),
    ifcModel([wall]),
    "piso.ifc",
  );
  try {
    const plan = await prepareReimport(
      doc,
      root.id,
      nextHash,
      "piso.ifc",
      cache,
      false,
    );
    expect(plan.ambiguous).toBe(true);
    expect(() =>
      applyReimport(
        doc,
        plan,
        {},
        { acceptPaths: false, removeMissing: false, bytes: 20 },
      ),
    ).toThrow(/jerarquía/);
  } finally {
    release();
  }
});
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
