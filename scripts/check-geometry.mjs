import { chromium } from "@playwright/test";
import { writeFile, readFile, mkdir } from "node:fs/promises";
import { validateBytes } from "gltf-validator";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:1420/qa.html");
  await page.waitForFunction(() => !!window.qa);
  const report = await page.evaluate(async () => {
    const q = window.qa;
    const { doc, cache, built } = await q.setup();
    const sofa = doc.nodes.find((n) => n.name === "Sofá Lino");
    const cabinet = doc.nodes.find((n) => n.name === "Armario Roble");
    const lamp = doc.nodes.find((n) => n.name === "Lámpara Aura");
    cabinet.published = false;
    lamp.visible = false;
    doc.options.push({
      id: "lamp-option",
      label: "Lámpara",
      nodeId: lamp.id,
      slot: 0,
      kind: "visibility",
      initial: "off",
      published: true,
      values: [
        { id: "off", label: "No", visible: false },
        { id: "on", label: "Sí", visible: true },
      ],
    });
    const p = await q.publication(doc, cache);
    if (p.manifest.scene.nodes.some((n) => n.id === cabinet.id))
      throw Error("Filtración de objeto privado");
    if (!p.manifest.scene.nodes.some((n) => n.id === lamp.id && !n.visible))
      throw Error("Variante invisible perdida");
    const extraction = await q.exportGLB(
      q.extractWorld(built.group, new Set([sofa.id])),
    );
    const reloaded = await q.loadGLB(extraction);
    let privateFound = false;
    reloaded.root.traverse((n) => {
      if (n.name === "Armario Roble") privateFound = true;
    });
    if (privateFound) throw Error("Extracción contiene otros objetos");
    const scene = new q.Group(),
      parent = new q.Group(),
      child = new q.Mesh(new q.BoxGeometry(), new q.MeshStandardMaterial());
    parent.scale.set(2, 1, 0.5);
    parent.rotation.y = 0.6;
    child.rotation.z = 0.7;
    child.position.set(1, 0.3, -2);
    child.userData.atelierId = "shear";
    scene.add(parent);
    parent.add(child);
    scene.updateMatrixWorld(true);
    const before = new q.Vector3(0.2, 0.5, -0.3).applyMatrix4(
      child.matrixWorld,
    );
    const out = q.extractWorld(scene, new Set(["shear"]));
    const bytes = await q.exportGLB(out);
    const reload = await q.loadGLB(bytes);
    let mesh;
    reload.root.traverse((n) => {
      if (n.isMesh) mesh = n;
    });
    reload.root.updateMatrixWorld(true);
    const after = new q.Vector3(0.2, 0.5, -0.3).applyMatrix4(mesh.matrixWorld);
    const error = before.distanceTo(after);
    if (error > 1e-5) throw Error("Error geométrico " + error);
    const r = new q.ImageRenderer(built.group, 320, 180, true);
    await r.warm(doc.camera);
    const alpha = q.base64(await r.png(doc.camera));
    r.dispose();
    return {
      geometricError: error,
      privateExcluded: true,
      invisiblePreserved: true,
      selection: q.base64(extraction),
      alpha,
    };
  });
  await writeFile(
    "examples/sofa-extraido.glb",
    Buffer.from(report.selection, "base64"),
  );
  await writeFile(
    "examples/render-alpha.png",
    Buffer.from(report.alpha, "base64"),
  );
  delete report.selection;
  delete report.alpha;
  const validator = await validateBytes(
    new Uint8Array(await readFile("examples/sofa-extraido.glb")),
    { uri: "sofa-extraido.glb" },
  );
  report.validator = validator.issues;
  if (validator.issues.numErrors) throw Error(JSON.stringify(validator.issues));
  await mkdir("examples/fixtures", { recursive: true });
  await writeFile("examples/geometry-qa.json", JSON.stringify(report, null, 2));
  console.log(report);
} finally {
  await browser.close();
}
