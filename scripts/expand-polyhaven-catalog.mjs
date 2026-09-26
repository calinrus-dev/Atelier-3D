import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
const choices = [
  ["sofa_02", "Sofá Chesterfield", "Salón"],
  ["sofa_03", "Sofá clásico tapizado", "Salón"],
  ["modern_arm_chair_01", "Butaca contemporánea", "Salón"],
  ["mid_century_lounge_chair", "Butaca de madera y piel", "Salón"],
  ["modern_coffee_table_01", "Mesa de centro contemporánea", "Salón"],
  ["coffee_table_round_01", "Mesa de centro redonda", "Salón"],
  ["dining_chair_02", "Silla de comedor tapizada", "Comedor"],
  ["dining_table", "Mesa de comedor con mantel", "Comedor"],
  ["bar_chair_round_01", "Taburete de madera", "Cocina"],
  ["modern_wooden_cabinet", "Aparador de madera", "Comedor"],
  ["side_table_01", "Mesa auxiliar", "Dormitorio"],
  ["throw_pillows_01", "Cojines textiles", "Dormitorio"],
  ["modern_ceiling_lamp_01", "Lámpara colgante", "Iluminación", "ceiling"],
  ["desk_lamp_arm_01", "Lámpara articulada", "Iluminación", "surface"],
  ["industrial_wall_lamp", "Aplique industrial", "Iluminación", "wall"],
  ["vintage_electric_kettle", "Hervidor eléctrico", "Cocina", "surface"],
  ["pot_enamel_01", "Olla esmaltada", "Cocina", "surface"],
  ["wooden_bowl_01", "Cuenco de madera", "Cocina", "surface"],
  ["ceramic_vase_01", "Jarrón cerámico", "Decoración", "surface"],
  ["outdoor_table_chair_set_01", "Mesa y sillas de exterior", "Exterior"],
  ["planter_pot_clay", "Maceta de barro", "Exterior"],
  ["drawer_cabinet", "Estantería con cajones", "Dormitorio"],
];
const meta = JSON.parse(
    await readFile("assets/source/polyhaven/metadata.json", "utf8"),
  ),
  manifest = JSON.parse(await readFile("public/catalog/manifest.json", "utf8")),
  io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
let total = 0;
async function download(file) {
  if (
    new URL(file.url).hostname !== "dl.polyhaven.org" ||
    !file.url.startsWith("https://")
  )
    throw Error("Unexpected host");
  if (file.size > 30e6 || total + file.size > 300e6)
    throw Error("Asset budget exceeded");
  const r = await fetch(file.url, {
    headers: { "User-Agent": "Atelier3D/1.0 catalog curation" },
  });
  if (!r.ok) throw Error(file.url + " " + r.status);
  const b = new Uint8Array(await r.arrayBuffer());
  total += b.length;
  if (
    b.length !== file.size ||
    createHash("md5").update(b).digest("hex") !== file.md5
  )
    throw Error("Source checksum mismatch");
  return b;
}
for (const [id, name, category, mount = "floor"] of choices) {
  if (manifest.items.some((i) => i.id === "polyhaven-" + id)) continue;
  const r = await fetch("https://api.polyhaven.com/files/" + id, {
    headers: { "User-Agent": "Atelier3D/1.0 catalog curation" },
  });
  if (!r.ok) throw Error(r.status);
  const files = await r.json(),
    f = files.gltf?.["2k"]?.gltf ?? files.gltf?.["1k"]?.gltf;
  if (!f) throw Error("Missing GLTF: " + id);
  await writeFile(
    "assets/source/polyhaven/" + id + "-files.json",
    JSON.stringify(files, null, 2),
  );
  const json = JSON.parse(new TextDecoder().decode(await download(f))),
    resources = {};
  for (const [key, entry] of Object.entries(f.include ?? {}))
    resources[key] = await download(entry);
  if (json.skins?.length) throw Error("Rigged model: " + id);
  delete json.animations;
  const doc = await io.readJSON({ json, resources });
  const bytes = await io.writeBinary(doc);
  const entry = {
    id: "polyhaven-" + id,
    name,
    category,
    mount,
    dimensions: [1, 1, 1],
    scaleBasis: "source",
    style: "Detallado",
    file: "models/polyhaven-" + id + ".glb",
    thumbnail: "previews/polyhaven-" + id + ".png",
    credits: [
      {
        name: meta[id].name,
        author: Object.keys(meta[id].authors).join(", "),
        license: "CC0-1.0",
        url: "https://polyhaven.com/a/" + id,
        notes:
          "Fuente: Poly Haven. Dimensiones geométricas originales; no es una ficha de fabricante.",
      },
    ],
    baked: false,
  };
  await writeFile("public/catalog/" + entry.file, bytes);
  manifest.items.push(entry);
  await writeFile(
    "public/catalog/manifest.json",
    JSON.stringify(manifest, null, 2),
  );
  console.log(id, bytes.length);
}
await mkdir("public/catalog/licenses", { recursive: true });
await writeFile(
  "public/catalog/licenses/Poly-Haven.txt",
  "Poly Haven assets · CC0 1.0\nhttps://polyhaven.com/license\nhttps://creativecommons.org/publicdomain/zero/1.0/\n\nAuthors and source pages are recorded for each model in the catalog.\nModels are bundled locally; no live API calls or website thumbnails are used by the application.\n",
);
console.log({ models: choices.length, downloadedBytes: total });
