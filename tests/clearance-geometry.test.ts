import { it, expect } from "vitest";
import { Group, Mesh, BoxGeometry, MeshStandardMaterial } from "three";
import { newProject, identity } from "../packages/document";
import { geometryClearances } from "../packages/scene-core/clearance";
it("samples actual surfaces and ignores hidden parents and objects below hip height", async () => {
  const d = newProject("Pasos"),
    root = new Group(),
    hash = "a".repeat(64);
  d.resources[hash] = { name: "test", bytes: 1 };
  for (const [id, x, height] of [
    ["a", 0, 1.5],
    ["b", 1.5, 1.5],
    ["low", -0.9, 0.3],
  ] as const) {
    const mesh = new Mesh(
      new BoxGeometry(1, height, 1),
      new MeshStandardMaterial(),
    );
    mesh.position.set(x, height / 2, 0);
    mesh.userData.atelierId = id;
    root.add(mesh);
    d.nodes.push({
      id,
      name: id,
      parentId: null,
      path: id,
      asset: hash,
      matrix: identity(),
      visible: true,
      locked: false,
      published: true,
      materials: {},
      catalogId: id,
    });
  }
  const warnings = await geometryClearances(
    d,
    root,
    0.8,
    new AbortController().signal,
  );
  expect(warnings).toHaveLength(1);
  expect(warnings[0].width).toBeCloseTo(0.5);
  expect(warnings[0].name).not.toContain("low");
  d.nodes.find((n) => n.id === "b")!.visible = false;
  expect(
    await geometryClearances(d, root, 0.8, new AbortController().signal),
  ).toHaveLength(0);
  const abort = new AbortController();
  abort.abort();
  await expect(
    geometryClearances(d, root, 0.8, abort.signal),
  ).rejects.toThrow();
});
