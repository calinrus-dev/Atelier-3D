import { expect, test } from "@playwright/test";

test("la publicación GLB conserva una puerta practicable y el vidrio de una medianera", async ({
  page,
  baseURL,
}) => {
  await page.goto(new URL("/qa.html", baseURL ?? "http://127.0.0.1:1420").href);
  const result = await page.evaluate(
    async (root) => {
      const { defaultRoom, newProject }: typeof import("../packages/document") =
        await import(root + "packages/document/index.ts");
      const {
        applyWallOpening,
      }: typeof import("../packages/scene-core/wall-openings") = await import(
        root + "packages/scene-core/wall-openings.ts"
      );
      const {
        adjacentMatrix,
      }: typeof import("../packages/scene-core/apartment") = await import(
        root + "packages/scene-core/apartment.ts"
      );
      const { roomNodes }: typeof import("../apps/desktop/src/templates") =
        await import(root + "apps/desktop/src/templates.ts");
      const {
        readAsset,
        readProject,
        saveProject,
      }: typeof import("../apps/desktop/src/backend") = await import(
        root + "apps/desktop/src/backend.ts"
      );
      const {
        AssetCache,
        disposeSource,
        loadGLB,
      }: typeof import("../packages/scene-core") = await import(
        root + "packages/scene-core/index.ts"
      );
      const { publication }: typeof import("../packages/export-core") =
        await import(root + "packages/export-core/index.ts");
      const {
        capsuleClear,
      }: typeof import("../packages/scene-core/spatial-index") = await import(
        root + "packages/scene-core/spatial-index.ts"
      );

      const doc = newProject("Medianera de prueba");
      const left = await roomNodes(defaultRoom),
        right = await roomNodes(defaultRoom);
      doc.nodes.push(...left.nodes, ...right.nodes);
      Object.assign(doc.resources, left.resources, right.resources);
      const room = doc.nodes.find((n) => n.id === left.rootId)!;
      doc.nodes.find((n) => n.id === right.rootId)!.matrix = adjacentMatrix(
        room,
        defaultRoom,
        "east",
      );
      const door = applyWallOpening(doc, left.rootId, {
        action: "insert",
        kind: "door",
        wall: "east",
        offset: 0.4,
        width: 0.95,
        leaf: { enabled: true, angle: 90, hinge: "start", color: "#c8b99e" },
      });
      applyWallOpening(doc, left.rootId, {
        action: "insert",
        kind: "window",
        wall: "east",
        offset: 2,
        width: 1,
        sill: 0.9,
        height: 1,
      });
      await saveProject(doc);
      const saved = await readProject(doc.id);
      const wallIds = saved.nodes
        .filter(
          (n) =>
            (n.parentId === left.rootId && n.surfaceRole === "east") ||
            (n.parentId === right.rootId && n.surfaceRole === "west"),
        )
        .map((n) => n.id);
      const cache = new AssetCache(readAsset);
      try {
        const { manifest, bytes } = await publication(saved, cache);
        const { root: model } = await loadGLB(bytes);
        try {
          const walls: import("three").Object3D[] = [];
          let glass = 0;
          model.traverse((o) => {
            if (wallIds.includes(o.userData.atelierId)) walls.push(o);
            if (o.name.startsWith("Vidrio")) glass++;
          });
          const point = (z: number) =>
            model.position.clone().set(2.575, 1.65, z);
          const opening = manifest.scene.architecture!.walls.find(
            (w) => w.faces.length === 2,
          )!.openings;
          return {
            wallCount: walls.length,
            glass,
            passage: walls.every((w) =>
              capsuleClear(w, point(-1.125), 0, 1.65),
            ),
            solid: walls.every((w) => !capsuleClear(w, point(1.7), 0, 1.65)),
            width: saved.nodes
              .find((n) => n.id === left.rootId)!
              .roomConfig!.openings!.find((o) => o.id === door)!.width,
            kind: opening.map((o) => o.kind).sort(),
            leaf: manifest.scene.nodes.filter(
              (n) => n.behavior?.kind === "hinge",
            ).length,
          };
        } finally {
          disposeSource(model);
        }
      } finally {
        await cache.dispose();
      }
    },
    "/@fs/" + process.cwd().replaceAll("\\", "/") + "/",
  );
  expect(result).toEqual({
    wallCount: 2,
    glass: 1,
    passage: true,
    solid: true,
    width: 0.95,
    kind: ["door", "window"],
    leaf: 1,
  });
});
