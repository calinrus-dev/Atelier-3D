import fs from "node:fs/promises";
const added = [
  ["loungeDesignSofa", "Sofá modular", "Salón", 2.4, 0.8, 0.9],
  ["loungeSofaCorner", "Sofá de esquina", "Salón", 2.5, 0.82, 2],
  ["loungeSofaOttoman", "Reposapiés", "Salón", 0.7, 0.45, 0.6],
  ["tableCoffeeGlass", "Mesa de centro de cristal", "Salón", 1.1, 0.42, 0.6],
  ["kitchenFridgeBuiltIn", "Frigorífico integrado", "Cocina", 0.6, 2.1, 0.6],
  ["kitchenFridgeLarge", "Frigorífico doble", "Cocina", 0.92, 1.8, 0.75],
  [
    "kitchenCabinetUpperDouble",
    "Armario alto doble",
    "Cocina",
    1.2,
    0.7,
    0.35,
    "wall",
  ],
  [
    "kitchenCabinetUpperCorner",
    "Armario alto de esquina",
    "Cocina",
    0.6,
    0.7,
    0.6,
    "wall",
  ],
  ["kitchenCabinetCornerRound", "Módulo curvo", "Cocina", 0.6, 0.9, 0.6],
  ["kitchenBarEnd", "Isla terminal", "Cocina", 0.65, 0.92, 0.65],
  ["kitchenStove", "Cocina de gas", "Cocina", 0.6, 0.9, 0.6],
  ["toaster", "Tostadora", "Cocina", 0.3, 0.22, 0.2, "surface"],
  ["kitchenBlender", "Batidora", "Cocina", 0.2, 0.38, 0.2, "surface"],
  ["bathroomCabinet", "Columna de baño", "Baño", 0.4, 1.8, 0.35],
  ["bathroomSink", "Lavabo con pedestal", "Baño", 0.55, 0.85, 0.48],
  ["showerRound", "Ducha semicircular", "Baño", 0.9, 2.1, 0.9],
  ["toilet", "Inodoro redondeado", "Baño", 0.38, 0.8, 0.65],
  ["dryer", "Secadora", "Baño", 0.6, 0.85, 0.6],
  ["washerDryerStacked", "Lavadora y secadora", "Baño", 0.6, 1.75, 0.65],
  ["cabinetBed", "Mesita abierta", "Dormitorio", 0.45, 0.5, 0.4],
  ["bookcaseClosedWide", "Armario bajo ancho", "Dormitorio", 1.4, 1.1, 0.5],
  ["benchCushionLow", "Banco bajo tapizado", "Vestíbulo", 1.2, 0.44, 0.45],
  ["deskCorner", "Escritorio de esquina", "Despacho", 1.5, 0.74, 1.3],
  [
    "chairModernFrameCushion",
    "Silla de estructura metálica",
    "Comedor",
    0.5,
    0.82,
    0.5,
  ],
  ["tableGlass", "Mesa de cristal", "Comedor", 1.6, 0.75, 0.9],
  ["tableCloth", "Mesa con mantel", "Comedor", 1.6, 0.75, 0.9],
  ["lampSquareFloor", "Lámpara de pie cuadrada", "Iluminación", 0.4, 1.65, 0.4],
  [
    "lampSquareTable",
    "Lámpara de mesa cuadrada",
    "Iluminación",
    0.25,
    0.4,
    0.25,
    "surface",
  ],
  ["plantSmall2", "Planta compacta", "Decoración", 0.22, 0.32, 0.22, "surface"],
  ["plantSmall3", "Planta frondosa", "Decoración", 0.3, 0.45, 0.3, "surface"],
  ["rugRound", "Alfombra circular", "Decoración", 1.6, 0.012, 1.6],
];
const manifest = JSON.parse(
  await fs.readFile("public/catalog/manifest.json", "utf8"),
);
for (const [key, name, category, w, h, d, mount = "floor"] of added) {
  const id = "kenney-" + key;
  if (manifest.items.some((i) => i.id === id)) continue;
  await fs.copyFile(
    "assets/source/kenney/Models/GLTF format/" + key + ".glb",
    "public/catalog/models/" + id + ".glb",
  );
  manifest.items.push({
    id,
    name,
    category,
    mount,
    dimensions: [w, h, d],
    scaleBasis: "reference",
    style: "Esquemático",
    file: "models/" + id + ".glb",
    thumbnail: "previews/" + id + ".png",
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
    baked: false,
  });
}
await fs.writeFile(
  "public/catalog/manifest.json",
  JSON.stringify(manifest, null, 2),
);
console.log(
  manifest.items.length +
    " modelos, " +
    added.length +
    " nuevas piezas de base",
);
