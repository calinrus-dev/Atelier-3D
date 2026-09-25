import { Document, NodeIO } from "@gltf-transform/core";
import { readFile, writeFile, mkdir } from "node:fs/promises";
const dir = "examples/fixtures";
await mkdir(dir, { recursive: true });
const doc = new Document();
const buffer = doc.createBuffer("Geometry");
const positions = doc
  .createAccessor()
  .setType("VEC3")
  .setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))
  .setBuffer(buffer);
const uv = doc
  .createAccessor()
  .setType("VEC2")
  .setArray(new Float32Array([0, 0, 1, 0, 0, 1]))
  .setBuffer(buffer);
const texture = doc
  .createTexture("Textura propia")
  .setMimeType("image/png")
  .setImage(new Uint8Array(await readFile("examples/render-alpha.png")));
const material = doc
  .createMaterial("Tapizado")
  .setBaseColorTexture(texture)
  .setDoubleSided(true);
const primitive = doc
  .createPrimitive()
  .setAttribute("POSITION", positions)
  .setAttribute("TEXCOORD_0", uv)
  .setMaterial(material);
const mesh = doc
  .createMesh("Dos slots")
  .addPrimitive(primitive)
  .addPrimitive(
    primitive
      .clone()
      .setMaterial(material.clone().setBaseColorFactor([0.5, 0.2, 0.2, 1])),
  );
const parent = doc
  .createNode("Padre transformado")
  .setScale([2, 1, 0.5])
  .setRotation([0, Math.sin(0.3), 0, Math.cos(0.3)]);
for (let i = 0; i < 4; i++)
  parent.addChild(
    doc
      .createNode("Mismo nombre")
      .setMesh(mesh)
      .setTranslation([i * 1.2, 0, 0]),
  );
doc.createScene("Fixture").addChild(parent);
const io = new NodeIO();
await io.write(`${dir}/instancias-slots.glb`, doc);
const json = await io.writeJSON(doc);
const files = {};
for (const [key, value] of Object.entries(json.resources)) {
  const renamed = key.endsWith(".png") ? "madera á.png" : "habitación.bin";
  files[renamed] = value;
  for (const item of [
    ...(json.json.buffers ?? []),
    ...(json.json.images ?? []),
  ])
    if (item.uri === key) item.uri = renamed;
  await writeFile(`${dir}/${renamed}`, value);
}
await writeFile(`${dir}/textura-externa.gltf`, JSON.stringify(json.json));
await writeFile(
  `${dir}/faltante.gltf`,
  JSON.stringify({
    ...json.json,
    buffers: [{ byteLength: 4096, uri: "no-existe.bin" }],
  }),
);
await writeFile(`${dir}/corrupto.glb`, Buffer.from("glTFbad"));
await writeFile(
  `${dir}/extension-no-soportada.gltf`,
  JSON.stringify({ ...json.json, extensionsRequired: ["ATELIER_unknown"] }),
);
console.log("Fixtures escritos");
