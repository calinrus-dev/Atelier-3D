import {
  Group,
  Mesh,
  MeshStandardMaterial,
  BoxGeometry,
  CylinderGeometry,
} from "three";
import { createProceduralModel } from "./modelFactory";
import { proceduralModels } from "./proceduralModels";
const colors: Record<string, string> = {
  linen: "#c5b9a6",
  walnut: "#77513c",
  oak: "#bd9466",
  black: "#292e2a",
  brass: "#b89456",
  olive: "#67735a",
  cushion: "#a46548",
};
export function roomShell(
  width = 6.4,
  depth = 4.8,
  height = 2.8,
  thickness = 0.16,
) {
  const root = new Group();
  root.name = "Arquitectura";
  const box = (
    name: string,
    size: [number, number, number],
    position: [number, number, number],
    color: string,
  ) => {
    const mesh = new Mesh(
      new BoxGeometry(...size),
      new MeshStandardMaterial({ color, roughness: 0.8 }),
    );
    mesh.name = name;
    mesh.material.name = name;
    mesh.position.set(...position);
    root.add(mesh);
  };
  box("Suelo", [width, 0.12, depth], [0, -0.06, 0], "#c5ae8f");
  box(
    "Pared del fondo",
    [width, height, thickness],
    [0, height / 2, -depth / 2],
    "#e7e4db",
  );
  box(
    "Pared lateral",
    [thickness, height, depth],
    [-width / 2, height / 2, 0],
    "#d2d5c8",
  );
  return root;
}
export function demoRoom() {
  const root = new Group();
  root.name = "Salón Serena";
  root.add(roomShell());
  const add = (
    key: string,
    name: string,
    p: [number, number, number],
    rotation = 0,
    scale = 1,
  ) => {
    const group = createProceduralModel(proceduralModels[key]);
    group.name = name;
    group.position.set(...p);
    group.rotation.y = rotation;
    group.scale.setScalar(scale);
    group.traverse((n) => {
      if (n instanceof Mesh) {
        const key = n.userData.materialId as string;
        n.material = new MeshStandardMaterial({
          color: colors[key] ?? "#c5b9a6",
          roughness: key === "brass" ? 0.25 : 0.8,
          metalness: key === "brass" ? 0.7 : 0,
        });
        n.material.name = key;
      }
    });
    root.add(group);
  };
  add("procedural:sofa-3", "Sofá Lino", [0.3, 0, -1.5]);
  add("procedural:chair", "Sillón Oliva", [-1.85, 0, 0.4], Math.PI / 2);
  add("procedural:table-round", "Mesa Arco", [0.35, 0, 0.15], 0, 0.72);
  add("procedural:sideboard", "Aparador Nogal", [-2.78, 0, -0.85], Math.PI / 2);
  add("procedural:wardrobe", "Armario Roble", [2.15, 0, -2]);
  const lamp = new Group();
  lamp.name = "Lámpara Aura";
  lamp.position.set(1.9, 0, -0.75);
  const mat = new MeshStandardMaterial({
    color: "#aa875b",
    metalness: 0.65,
    roughness: 0.3,
  });
  for (const [name, r1, r2, h, y] of [
    ["Base", 0.22, 0.22, 0.05, 0.025],
    ["Pie", 0.018, 0.018, 1.65, 0.85],
    ["Pantalla", 0.22, 0.37, 0.35, 1.7],
  ] as [string, number, number, number, number][]) {
    const m = new Mesh(
      new CylinderGeometry(r1, r2, h, 40),
      name === "Pantalla"
        ? new MeshStandardMaterial({ color: "#efe0bd", roughness: 0.9 })
        : mat,
    );
    m.name = name;
    m.position.y = y;
    lamp.add(m);
  }
  root.add(lamp);
  const rug = new Mesh(
    new BoxGeometry(3.2, 0.025, 2.15),
    new MeshStandardMaterial({ color: "#e1d7c5", roughness: 1 }),
  );
  rug.name = "Alfombra";
  rug.position.set(0.1, 0.015, 0.1);
  root.add(rug);
  root.updateMatrixWorld(true);
  return root;
}
