import { Matrix4, Quaternion, Vector3 } from "three";
import {
  defaultRoom,
  newProject,
  type Project,
  type RoomConfig,
} from "../../../packages/document";
import {
  architecturalSource,
  initializeRoom,
} from "../../../packages/scene-core/architecture";
import {
  exportGLB,
  importNodes,
  loadGLB,
  disposeSource,
  buildScene,
  AssetCache,
} from "../../../packages/scene-core";
import { fitCamera } from "../../../packages/viewer-runtime/render";
import { storeAsset, readAsset } from "./backend";
import { catalog, catalogNodes } from "./catalog";
import type { Surface } from "../../../packages/scene-core/surfaces";
type Placement = [string, number, number, number, number?];
export interface RoomTemplate {
  id: string;
  name: string;
  size: [number, number];
  floor: Surface;
  floorColor: string;
  wall: Surface;
  wallColor: string;
  items: Placement[];
}
export const roomTemplates: RoomTemplate[] = [
  {
    id: "living",
    name: "Salón",
    size: [5.6, 4.4],
    floor: "parquet",
    floorColor: "#b99d77",
    wall: "paint",
    wallColor: "#e4e1d7",
    items: [
      ["sheenwoodleathersofa", 0, 0, -1.5],
      ["sheenchair", -1.65, 0, 0.15, 55],
      ["kenney-tableCoffee", 0, 0, 0.1],
      ["kenney-rugRectangle", 0, 0, 0.05],
      ["kenney-lampRoundFloor", 2, 0, -1.2],
      ["kenney-pottedPlant", -2.15, 0, -1.55],
    ],
  },
  {
    id: "kitchen",
    name: "Cocina",
    size: [4.4, 3.8],
    floor: "tiles",
    floorColor: "#d2c9b8",
    wall: "paint",
    wallColor: "#e5e6df",
    items: [
      ["kenney-kitchenFridge", -1.65, 0, -1.5],
      ["kenney-kitchenCabinetDrawer", -0.98, 0, -1.6],
      ["kenney-kitchenSink", -0.38, 0, -1.6],
      ["kenney-kitchenStoveElectric", 0.22, 0, -1.6],
      ["kenney-kitchenCabinet", 0.82, 0, -1.6],
      ["kenney-kitchenCabinet", 1.42, 0, -1.6],
      ["kenney-kitchenCabinetUpper", -0.98, 1.5, -1.72],
      ["kenney-kitchenCabinetUpper", -0.38, 1.5, -1.72],
      ["kenney-hoodModern", 0.22, 1.65, -1.64],
      ["kenney-kitchenCoffeeMachine", 1.25, 0.9, -1.58],
      ["kenney-kitchenBar", 0.25, 0, 0.45],
      ["kenney-stoolBar", 0, 0, 1.1],
      ["kenney-stoolBar", 0.65, 0, 1.1],
    ],
  },
  {
    id: "bathroom",
    name: "Baño",
    size: [3.2, 3],
    floor: "terrazzo",
    floorColor: "#ded7cb",
    wall: "tiles",
    wallColor: "#d7dfd8",
    items: [
      ["kenney-bathtub", -1.13, 0, -0.4],
      ["kenney-bathroomSinkSquare", 0.4, 0, -1.18],
      ["kenney-bathroomMirror", 0.4, 1.15, -1.46],
      ["kenney-toiletSquare", 1.17, 0, -1.12],
      ["kenney-shower", 1.12, 0, 0.97],
      ["kenney-plantSmall1", -0.95, 0.6, -1.15],
    ],
  },
  {
    id: "bedroom",
    name: "Dormitorio",
    size: [4.4, 4.2],
    floor: "oak",
    floorColor: "#c4a47c",
    wall: "paint",
    wallColor: "#dce0d4",
    items: [
      ["kenney-bedDouble", 0, 0, -0.85],
      ["kenney-cabinetBedDrawer", -1.12, 0, -1.68],
      ["kenney-cabinetBedDrawer", 1.12, 0, -1.68],
      ["kenney-lampRoundTable", -1.12, 0.5, -1.68],
      ["kenney-bookcaseClosedDoors", 1.56, 0, 1.2, 90],
      ["kenney-rugRectangle", 0, 0, 0.4],
      ["kenney-ceilingFan", 0, 2.32, 0],
    ],
  },
  {
    id: "dining",
    name: "Comedor",
    size: [4.8, 4],
    floor: "parquet",
    floorColor: "#b18c62",
    wall: "paint",
    wallColor: "#e6dfd4",
    items: [
      ["kenney-table", 0, 0, 0],
      ["kenney-chairCushion", -0.45, 0, 0.85, 180],
      ["kenney-chairCushion", 0.45, 0, 0.85, 180],
      ["kenney-chairCushion", -0.45, 0, -0.85],
      ["kenney-chairCushion", 0.45, 0, -0.85],
      ["kenney-sideTableDrawers", 0, 0, -1.75],
      ["kenney-lampSquareCeiling", 0, 2.42, 0],
      ["kenney-pottedPlant", -1.85, 0, -1.45],
    ],
  },
  {
    id: "entry",
    name: "Vestíbulo",
    size: [3, 3.6],
    floor: "marble",
    floorColor: "#d4cfc5",
    wall: "plaster",
    wallColor: "#d3c5b5",
    items: [
      ["kenney-sideTable", 0, 0, -1.61],
      ["kenney-bathroomMirror", 0, 1.15, -1.75],
      ["kenney-benchCushion", -1.23, 0, 0.4, 90],
      ["kenney-coatRackStanding", 1.05, 0, -1.1],
      ["kenney-rugDoormat", 0, 0, 1.25],
      ["kenney-plantSmall1", 0.3, 0.8, -1.6],
    ],
  },
  {
    id: "office",
    name: "Despacho",
    size: [3.8, 3.5],
    floor: "concrete",
    floorColor: "#bdb7ac",
    wall: "paint",
    wallColor: "#dfe0d7",
    items: [
      ["kenney-desk", 0, 0, -1.35],
      ["kenney-computerScreen", 0, 0.74, -1.5],
      ["kenney-chairDesk", 0, 0, -0.5, 180],
      ["kenney-bookcaseOpen", -1.5, 0, -0.9, 90],
      ["kenney-pottedPlant", 1.3, 0, -1.25],
    ],
  },
];
export async function roomNodes(config: RoomConfig) {
  const source = architecturalSource();
  let bytes: ArrayBuffer;
  try {
    bytes = await exportGLB(source);
  } finally {
    disposeSource(source);
  }
  const hash = await storeAsset(bytes),
    loaded = await loadGLB(bytes);
  const nodes = importNodes(loaded.root, hash);
  disposeSource(loaded.root);
  const root = initializeRoom(nodes, config);
  return {
    nodes,
    rootId: root.id,
    resources: {
      [hash]: { name: "Arquitectura.glb", bytes: bytes.byteLength },
    },
  };
}
export async function makeTemplate(
  template: RoomTemplate,
  onProgress?: (done: number, total: number) => void,
): Promise<Project> {
  const d = newProject(template.name),
    config = {
      ...defaultRoom,
      width: template.size[0],
      depth: template.size[1],
    };
  const room = await roomNodes(config);
  d.nodes = room.nodes;
  d.resources = room.resources;
  d.nodes.find((n) => n.id === room.rootId)!.name = template.name;
  for (const n of d.nodes.filter((n) => n.surfaceRole))
    n.materials = {
      0: {
        surface:
          n.surfaceRole === "floor"
            ? template.floor
            : n.surfaceRole === "ceiling"
              ? "paint"
              : template.wall,
        color:
          n.surfaceRole === "floor"
            ? template.floorColor
            : n.surfaceRole === "ceiling"
              ? "#edeae3"
              : template.wallColor,
        tileSize: template.floor === "tiles" ? 0.6 : 1,
        roughness: 0.78,
      },
    };
  const items = await catalog();
  let done = 0;
  for (const [id, x, y, z, angle = 0] of template.items) {
    const item = items.find((i) => i.id === id);
    if (!item) throw Error("Modelo de plantilla ausente: " + id);
    const part = await catalogNodes(item),
      root = part.nodes[0];
    root.parentId = room.rootId;
    root.support = item.mount;
    root.matrix = new Matrix4()
      .compose(
        new Vector3(x, y, z),
        new Quaternion().setFromAxisAngle(
          new Vector3(0, 1, 0),
          (angle * Math.PI) / 180,
        ),
        new Vector3(1, 1, 1),
      )
      .toArray();
    d.nodes.push(...part.nodes);
    Object.assign(d.resources, part.resources);
    onProgress?.(++done, template.items.length);
  }
  const cache = new AssetCache(readAsset),
    built = await buildScene(d, cache);
  // Fit the exterior envelope; the viewport handles its non-destructive cutaway.
  d.camera = fitCamera(built.group, 1.6);
  built.dispose();
  await cache.dispose();
  return d;
}
