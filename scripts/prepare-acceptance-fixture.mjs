import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const root = "/@fs/" + process.cwd().replaceAll("\\", "/") + "/";
const browser = await chromium.launch({
  channel: process.env.CI ? undefined : "msedge",
  headless: true,
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.waitForFunction(() => window.qa);
  const fixture = await page.evaluate(async (root) => {
    const q = window.qa,
      doc = q.validateProject(
        await q.makeTemplate(q.roomTemplates.find((t) => t.id === "apartment")),
      );
    doc.name = "Verificación 1.0 · Piso";
    const cache = new q.AssetCache(q.readAsset),
      built = await q.buildScene(doc, cache);
    const { walkStart } = await import(
        root + "packages/viewer-runtime/walking.ts"
      ),
      { connectWalkPoints } = await import(
        root + "packages/viewer-runtime/route.ts"
      );
    const rooms = doc.nodes.filter((n) => n.roomConfig),
      object = built.map.get(rooms[1].id),
      position = walkStart(
        built.group,
        object,
        object.localToWorld(new q.Vector3(0, 1.65, 0)),
        0,
        1.65,
      );
    const path = await connectWalkPoints(
      built.group,
      [
        { position: [0, 1.65, -3.8], target: [0, 1.65, 0], fov: 65 },
        {
          position: position.toArray(),
          target: position
            .clone()
            .add(new q.Vector3(0, 0, -1))
            .toArray(),
          fov: 65,
        },
      ],
      1.65,
      new AbortController().signal,
    );
    doc.film = {
      soundtrack: true,
      volume: 0.25,
      shots: [
        {
          ...q.makeShot(null, "path", "Entrada y salón"),
          path,
          duration: 3,
          walkBob: true,
        },
        { ...q.makeShot(rooms[2].id, "orbit-left", "Dormitorio"), duration: 3 },
        { ...q.makeShot(rooms[3].id, "rise", "Cocina"), duration: 3 },
      ],
    };
    doc.film.shots[0].events = [
      {
        id: "light-change",
        at: 1,
        kind: "light",
        lightId: doc.lights[0].id,
        enabled: true,
        intensity: 0.4,
      },
    ];
    const film = new q.FilmRenderer(built, doc, doc.film.shots, 480, 270);
    await film.warm();
    const masks = [];
    for (let t = 3; t < 6; t += 0.125) {
      film.draw(t);
      const mask = [];
      built.group.traverse((o) => {
        if (o.userData.surfaceRole) mask.push(o.uuid + ":" + o.visible);
      });
      masks.push(mask.join("|"));
    }
    film.dispose();
    built.dispose();
    await cache.dispose();
    const assets = {};
    for (const h of Object.keys(doc.resources))
      assets[h] = q.base64(await q.readAsset(h));
    return {
      document: doc,
      assets,
      report: {
        rooms: rooms.length,
        nodes: doc.nodes.length,
        pathPoints: path.length,
        wallMaskStable: new Set(masks).size === 1,
      },
    };
  }, root);
  if (!fixture.report.wallMaskStable)
    throw Error("La máscara de paredes cambió dentro de la toma");
  await mkdir(".local-test", { recursive: true });
  await writeFile(".local-test/native-fixture.json", JSON.stringify(fixture));
  console.log(fixture.report);
} finally {
  await browser.close();
}
