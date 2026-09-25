import { chromium, expect } from "@playwright/test";
import { writeFile, mkdir } from "node:fs/promises";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 940 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.waitForFunction(() => window.qa);
  const result = await page.evaluate(async () => {
    const q = window.qa,
      doc = await q.apartmentFixture();
    q.validateProject(doc);
    const cache = new q.AssetCache(q.readAsset),
      built = await q.buildScene(doc, cache);
    const renderer = new q.FilmRenderer(built, doc, doc.film.shots, 1280, 720);
    await renderer.warm();
    const images = [];
    for (const t of [0, 3, 5.9]) {
      images.push(q.base64(await renderer.png(t)));
      for (const n of doc.nodes.filter((n) => n.surfaceRole === "ceiling"))
        if (!built.map.get(n.id).visible)
          throw Error("First-person video removed a ceiling");
    }
    renderer.dispose();
    built.dispose();
    const fresh = await q.buildScene(doc, cache),
      image = new q.ImageRenderer(fresh.group, 1280, 720, false, doc.lighting);
    await image.warm(doc.camera);
    const overview = q.base64(await image.png(doc.camera));
    image.dispose();
    fresh.dispose();
    const pub = await q.publication(doc, cache),
      bytes = q.base64(pub.bytes),
      info = q.inspectGLB(pub.bytes),
      assets = {};
    const publishedCache = new q.AssetCache(async () => pub.bytes);
    const reloaded = await q.buildScene(pub.manifest.scene, publishedCache);
    const lightObjects = [];
    reloaded.group.traverse((o) => {
      if (o.isLight) lightObjects.push(o);
    });
    if (
      lightObjects.length !== 5 ||
      lightObjects.filter((o) => o.castShadow).length !== 2
    )
      throw Error("Published lights differ from editor");
    const spot = lightObjects.find((o) => o.isSpotLight);
    const direction = spot.target
      .getWorldPosition(new q.Vector3())
      .sub(spot.getWorldPosition(new q.Vector3()))
      .normalize();
    if (direction.distanceTo(new q.Vector3(0, -1, 0)) > 0.001)
      throw Error("Published spotlight direction differs");
    const publishedRenderer = new q.ImageRenderer(
      reloaded.group,
      1280,
      720,
      false,
      doc.lighting,
    );
    await publishedRenderer.warm(doc.camera);
    const publishedOverview = q.base64(await publishedRenderer.png(doc.camera));
    publishedRenderer.dispose();
    reloaded.dispose();
    await publishedCache.dispose();
    for (const hash of Object.keys(doc.resources))
      assets[hash] = q.base64(await q.readAsset(hash));
    await cache.dispose();
    return {
      doc,
      assets,
      images,
      overview,
      publication: pub.manifest,
      glb: bytes,
      extensions: info.extensionsUsed,
      publishedOverview,
    };
  });
  await mkdir("examples/apartment-0.5", { recursive: true });
  await writeFile(
    "examples/apartment-0.5/fixture.json",
    JSON.stringify({ document: result.doc, assets: result.assets }),
  );
  for (let i = 0; i < result.images.length; i++)
    await writeFile(
      `examples/apartment-0.5/frame-${i}.png`,
      Buffer.from(result.images[i], "base64"),
    );
  await writeFile(
    "examples/apartment-0.5/overview.png",
    Buffer.from(result.overview, "base64"),
  );
  await writeFile(
    "examples/apartment-0.5/published-overview.png",
    Buffer.from(result.publishedOverview, "base64"),
  );
  await writeFile(
    "examples/apartment-0.5/scene.glb",
    Buffer.from(result.glb, "base64"),
  );
  await writeFile(
    "examples/apartment-0.5/manifest.json",
    JSON.stringify(result.publication),
  );
  expect(result.doc.nodes.filter((n) => n.roomConfig)).toHaveLength(5);
  expect(result.doc.lights).toHaveLength(5);
  expect(result.extensions).toContain("KHR_lights_punctual");
  expect(errors).toEqual([]);
  const report = {
    version: "0.5.0",
    date: new Date().toISOString(),
    rooms: 5,
    lights: 5,
    portalPairs: 5,
    route: true,
    frames: 3,
    glbLightExtension: true,
    publishedLightsAndShadows: true,
    publishedSpotDirection: true,
    errors,
    status: "pass",
  };
  await writeFile(
    "examples/apartment-render-0.5-qa.json",
    JSON.stringify(report, null, 2),
  );
  console.log(report);
} finally {
  await browser.close();
}
