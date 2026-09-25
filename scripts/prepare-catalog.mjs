import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const groups = {
  Salón: [
    ["loungeSofa", "Sofá de dos plazas", 1.9, 0.82, 0.86],
    ["loungeChairRelax", "Butaca", 0.8, 0.85, 0.85],
    ["tableCoffee", "Mesa de centro", 1.1, 0.42, 0.55],
    ["cabinetTelevisionDoors", "Mueble de televisión", 1.6, 0.5, 0.42],
    ["bookcaseOpen", "Estantería", 0.8, 1.8, 0.32],
    ["rugRectangle", "Alfombra", 2.4, 0.012, 1.6],
  ],
  Cocina: [
    ["kitchenCabinet", "Módulo bajo", 0.6, 0.9, 0.6],
    ["kitchenCabinetDrawer", "Cajonera de cocina", 0.6, 0.9, 0.6],
    ["kitchenCabinetCornerInner", "Módulo de esquina", 0.9, 0.9, 0.9],
    ["kitchenSink", "Fregadero", 0.6, 0.9, 0.6],
    ["kitchenStoveElectric", "Horno y placa", 0.6, 0.9, 0.6],
    ["kitchenFridge", "Frigorífico", 0.65, 1.85, 0.65],
    ["kitchenCabinetUpper", "Armario alto", 0.6, 0.7, 0.35, "wall"],
    ["hoodModern", "Campana", 0.6, 0.45, 0.5, "wall"],
    ["kitchenBar", "Isla de cocina", 1.2, 0.92, 0.65],
    ["stoolBar", "Taburete alto", 0.4, 0.75, 0.4],
    ["kitchenCoffeeMachine", "Cafetera", 0.26, 0.34, 0.35],
    ["kitchenMicrowave", "Microondas", 0.48, 0.28, 0.36],
  ],
  Baño: [
    ["bathtub", "Bañera", 0.75, 0.58, 1.7],
    ["bathroomSinkSquare", "Lavabo", 0.65, 0.85, 0.48],
    ["bathroomCabinetDrawer", "Mueble de baño", 0.65, 0.75, 0.45],
    ["bathroomMirror", "Espejo", 0.6, 0.8, 0.04, "wall"],
    ["toiletSquare", "Inodoro", 0.38, 0.8, 0.65],
    ["shower", "Ducha", 0.9, 2.1, 0.9],
    ["washer", "Lavadora", 0.6, 0.85, 0.6],
  ],
  Dormitorio: [
    ["bedDouble", "Cama doble", 1.6, 0.95, 2.1],
    ["bedSingle", "Cama individual", 0.95, 0.9, 2.05],
    ["bedBunk", "Litera", 1, 1.65, 2.05],
    ["cabinetBedDrawer", "Mesita de noche", 0.45, 0.5, 0.4],
    ["bookcaseClosedDoors", "Armario", 1.2, 2.1, 0.58],
    ["pillow", "Cojín", 0.5, 0.16, 0.5],
  ],
  Comedor: [
    ["table", "Mesa de comedor", 1.6, 0.75, 0.9],
    ["tableRound", "Mesa redonda", 1.1, 0.75, 1.1],
    ["chairCushion", "Silla tapizada", 0.48, 0.85, 0.5],
    ["chairRounded", "Silla de madera", 0.46, 0.82, 0.48],
    ["sideTableDrawers", "Aparador", 1.4, 0.8, 0.4],
  ],
  Vestíbulo: [
    ["benchCushion", "Banco", 1.1, 0.46, 0.4],
    ["coatRackStanding", "Perchero", 0.5, 1.75, 0.5],
    ["coatRack", "Perchero de pared", 0.6, 0.18, 0.1, "wall"],
    ["rugDoormat", "Felpudo", 0.8, 0.012, 0.45],
    ["sideTable", "Consola", 1, 0.8, 0.3],
  ],
  Despacho: [
    ["desk", "Escritorio", 1.2, 0.74, 0.6],
    ["chairDesk", "Silla de escritorio", 0.6, 1, 0.6],
    ["computerScreen", "Monitor", 0.55, 0.42, 0.18],
    ["laptop", "Portátil", 0.34, 0.25, 0.24],
  ],
  Iluminación: [
    ["lampRoundFloor", "Lámpara de pie", 0.4, 1.65, 0.4],
    ["lampRoundTable", "Lámpara de mesa", 0.28, 0.45, 0.28],
    ["lampSquareCeiling", "Lámpara de techo", 0.5, 0.28, 0.5, "ceiling"],
    ["lampWall", "Aplique", 0.22, 0.32, 0.25, "wall"],
    ["ceilingFan", "Ventilador de techo", 1.2, 0.38, 1.2, "ceiling"],
  ],
  Decoración: [
    ["pottedPlant", "Planta grande", 0.55, 1.2, 0.55],
    ["plantSmall1", "Planta pequeña", 0.2, 0.3, 0.2],
    ["books", "Libros", 0.3, 0.24, 0.2],
    ["televisionModern", "Televisor", 1.1, 0.7, 0.18],
  ],
};
await mkdir("public/catalog/models", { recursive: true });
await mkdir("public/catalog/previews", { recursive: true });
await mkdir("public/catalog/licenses", { recursive: true });
const items = [];
for (const [category, models] of Object.entries(groups))
  for (const [key, name, w, h, d, mount = "floor"] of models) {
    const id = "kenney-" + key;
    await cp(
      `assets/source/kenney/Models/GLTF format/${key}.glb`,
      `public/catalog/models/${id}.glb`,
    );
    items.push({
      id,
      name,
      category,
      mount,
      dimensions: [w, h, d],
      scaleBasis: "reference",
      style: "Esquemático",
      file: `models/${id}.glb`,
      thumbnail: `previews/${id}.png`,
      credits: [
        {
          name,
          author: "Kenney",
          license: "CC0-1.0",
          url: "https://kenney.nl/assets/furniture-kit",
          notes:
            "Escala ajustada a medidas de referencia editables; no es una ficha de fabricante.",
        },
      ],
    });
  }
for (const [key, name, author, license] of [
  [
    "SheenChair",
    "Butaca de terciopelo",
    "Eric Chadwick · Wayfair (2020)",
    "CC0-1.0",
  ],
  [
    "SheenWoodLeatherSofa",
    "Sofá de madera y cuero",
    "Fran Calvente (2021); mejoras de Eric Chadwick · Darmstadt Graphics Group (2024)",
    "CC-BY-4.0",
  ],
]) {
  const base = `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/${key}`;
  const response = await fetch(`${base}/glTF-Binary/${key}.glb`);
  if (!response.ok) throw Error(`Descarga ${key}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.subarray(0, 4).toString() !== "glTF") throw Error("No es un GLB");
  const id = key.toLowerCase();
  await writeFile(`public/catalog/models/${id}.glb`, bytes);
  const source = await fetch(`${base}/README.md`);
  if (!source.ok) throw Error("Falta la licencia del modelo");
  await writeFile(`public/catalog/licenses/${key}.md`, await source.text());
  items.push({
    id,
    name,
    category: "Salón",
    mount: "floor",
    dimensions: null,
    scaleBasis: "source",
    style: "Detallado",
    file: `models/${id}.glb`,
    thumbnail: `previews/${id}.png`,
    credits: [
      {
        name,
        author,
        license,
        url: `https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/${key}`,
        notes:
          "Escala del archivo de origen, centrado y apoyado en suelo. No se certifican cotas de fabricante.",
      },
    ],
  });
}
await cp(
  "assets/source/kenney/License.txt",
  "public/catalog/licenses/Kenney.txt",
);
for (const [name, url] of [
  [
    "CC0-1.0.txt",
    "https://creativecommons.org/publicdomain/zero/1.0/legalcode.txt",
  ],
  [
    "CC-BY-4.0.txt",
    "https://creativecommons.org/licenses/by/4.0/legalcode.txt",
  ],
]) {
  const r = await fetch(url);
  if (!r.ok) throw Error("Licencia no descargada");
  await writeFile(`public/catalog/licenses/${name}`, await r.text());
}
await writeFile(
  "public/catalog/manifest.json",
  JSON.stringify({ version: 1, items }, null, 2),
);
const sources = [];
for (const item of items) {
  const b = await readFile(`public/catalog/${item.file}`);
  sources.push({
    id: item.id,
    sha256: createHash("sha256").update(b).digest("hex"),
    bytes: b.length,
    credits: item.credits,
  });
}
await writeFile(
  "assets/source/catalog-sources.json",
  JSON.stringify(sources, null, 2),
);
console.log(`${items.length} modelos preparados`);
