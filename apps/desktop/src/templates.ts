import { t as uiText } from "../../../packages/i18n";
import { Matrix4, Quaternion, Vector3 } from "three";
import {
  defaultLighting,
  defaultRoom,
  newProject,
  type Project,
  type RoomConfig,
} from "../../../packages/document";
import { environments } from "../../../packages/document/environment";
import { connectRooms } from "../../../packages/scene-core/apartment";
import {
  architecturalSource,
  configureRoom,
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
import { catalog, catalogNodes, type SceneAssetStorage } from "./catalog";
import type { Surface } from "../../../packages/scene-core/surfaces";
type Placement = [string, number, number, number, number?];
export interface RoomTemplate {
  id: string;
  name: string;
  size: [number, number];
  apartment?: boolean;
  floor: Surface;
  floorColor: string;
  wall: Surface;
  wallColor: string;
  items: Placement[];
}
export const roomTemplates: RoomTemplate[] = [
  {
    id: "living",
    name: uiText("Salón"),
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
    name: uiText("Cocina"),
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
    name: uiText("Baño"),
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
    name: uiText("Dormitorio"),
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
    name: uiText("Comedor"),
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
    name: uiText("Vestíbulo"),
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
    name: uiText("Despacho"),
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
roomTemplates.push(
  {
    ...structuredClone(roomTemplates[0]),
    id: "living-pbr",
    name: uiText("Salón de madera y piel"),
    items: [
      ["polyhaven-sofa_02", 0, 0, -1.5],
      ["polyhaven-modern_arm_chair_01", -1.7, 0, 0.15, 55],
      ["polyhaven-modern_coffee_table_01", 0, 0, 0.15, 90],
      ["kenney-rugRectangle", 0, 0, 0.05],
      ["kenney-lampRoundFloor", 2, 0, -1.2],
      ["kenney-pottedPlant", -2.15, 0, -1.55],
    ],
  },
  {
    ...structuredClone(roomTemplates[4]),
    id: "dining-pbr",
    name: uiText("Comedor con textiles"),
    size: [5.2, 4.4],
    items: [
      ["polyhaven-dining_table", 0, 0, 0],
      ["polyhaven-dining_chair_02", -0.65, 0, 1.12, 180],
      ["polyhaven-dining_chair_02", 0.65, 0, 1.12, 180],
      ["polyhaven-dining_chair_02", -0.65, 0, -1.12],
      ["polyhaven-dining_chair_02", 0.65, 0, -1.12],
      ["polyhaven-modern_wooden_cabinet", 0, 0, -1.88],
      ["polyhaven-ceramic_vase_01", 0.7, 0.682, -1.88],
    ],
  },
  {
    ...structuredClone(roomTemplates[0]),
    id: "apartment",
    name: uiText("Piso de un dormitorio"),
    apartment: true,
    size: [11.85, 9.3],
    items: [],
  },
);
export async function roomNodes(config: RoomConfig, writeAsset = storeAsset) {
  const source = architecturalSource();
  let bytes: ArrayBuffer;
  try {
    bytes = await exportGLB(source);
  } finally {
    disposeSource(source);
  }
  const hash = await writeAsset(bytes),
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
  storage: SceneAssetStorage = { storeAsset, readAsset },
): Promise<Project> {
  if (template.apartment) return makeApartment(onProgress, storage);
  const d = newProject(template.name),
    hasWindow = [
      "living",
      "living-pbr",
      "dining",
      "dining-pbr",
      "bedroom",
      "office",
    ].includes(template.id),
    winWidth = Math.min(2.1, Math.max(1.2, template.size[0] * 0.42)),
    config = {
      ...defaultRoom,
      width: template.size[0],
      depth: template.size[1],
      openings: hasWindow
        ? [
            {
              id: `${template.id}-window`,
              kind: "window" as const,
              wall: "north",
              width: winWidth,
              height: 1.45,
              offset: Math.max(0.25, (template.size[0] - winWidth) / 2),
              sill: 0.85,
              frame: true,
              glass: true,
            },
          ]
        : undefined,
    };
  d.lighting = {
    ...defaultLighting,
    environment: {
      ...environments.day,
      sunAzimuth: 52,
      sunElevation: 34,
      sunIntensity: 2.1,
      ambient: 0.32,
      sky: true,
      exteriorContext:
        template.id === "office" || template.id === "dining-pbr"
          ? "courtyard"
          : "garden",
    },
  };
  const room = await roomNodes(config, storage.storeAsset);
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
    if (!item) throw Error(uiText("Modelo de plantilla ausente: ") + id);
    const part = await catalogNodes(item, storage),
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
  const cache = new AssetCache(storage.readAsset),
    built = await buildScene(d, cache);
  // Fit the exterior envelope; the viewport handles its non-destructive cutaway.
  d.camera = fitCamera(built.group, 1.6);
  const halfW = template.size[0] / 2,
    halfD = template.size[1] / 2;
  d.views = [
    {
      id: `${template.id}-general`,
      name: uiText("Vista general"),
      roomId: room.rootId,
      mode: "scene",
      published: true,
      camera: d.camera,
    },
    {
      id: `${template.id}-interior`,
      name: uiText("Interior"),
      roomId: room.rootId,
      mode: "scene",
      published: true,
      camera: {
        position: [halfW * 0.72, 1.5, halfD * 0.72],
        target: [-halfW * 0.15, 0.9, -halfD * 0.35],
        fov: 56,
      },
    },
    {
      id: `${template.id}-walk`,
      name: uiText("Recorrido"),
      roomId: room.rootId,
      mode: "walk",
      published: true,
      hotspot: true,
      camera: {
        position: [halfW * 0.52, 1.65, halfD * 0.55],
        target: [0, 1.4, -halfD * 0.4],
        fov: 65,
      },
    },
  ];
  built.dispose();
  await cache.dispose();
  return d;
}

async function makeApartment(
  onProgress?: (done: number, total: number) => void,
  storage: SceneAssetStorage = { storeAsset, readAsset },
): Promise<Project> {
  const d = newProject("Piso de un dormitorio");
  d.lighting = {
    ...defaultLighting,
    environment: {
      ...environments.day,
      ambient: 0.24,
      sunIntensity: 2,
      sky: true,
      exteriorContext: "garden",
    },
    exposure: 0.9,
  };
  const corridor: RoomTemplate = {
    ...roomTemplates[0],
    id: "corridor",
    name: uiText("Pasillo"),
    size: [1.4, 9],
    items: [],
  };
  const layout: [RoomTemplate, number, number][] = [
    [corridor, 0, 0],
    [roomTemplates.find((t) => t.id === "living-pbr")!, -3.65, -2.2],
    [roomTemplates.find((t) => t.id === "bedroom")!, -3.05, 2.25],
    [
      { ...roomTemplates.find((t) => t.id === "kitchen")!, size: [4.4, 4.2] },
      3.05,
      -2.25,
    ],
    [
      {
        ...roomTemplates.find((t) => t.id === "bathroom")!,
        size: [3.2, 4.35],
        items: roomTemplates
          .find((t) => t.id === "bathroom")!
          .items.map((item) =>
            item[0] === "kenney-bathtub"
              ? [item[0], item[1], item[2], -1.2]
              : item,
          ),
      },
      2.45,
      2.175,
    ],
  ];
  const roots: string[] = [];
  let done = 0;
  const total = layout.reduce((n, [t]) => n + t.items.length, 0);
  for (const [template, x, z] of layout) {
    const part = await makeTemplate(
      template,
      (n) => onProgress?.(done + n, total),
      storage,
    );
    done += template.items.length;
    const root = part.nodes.find((n) => n.roomConfig)!;
    root.matrix[12] = x;
    root.matrix[14] = z;
    roots.push(root.id);
    d.nodes.push(...part.nodes);
    Object.assign(d.resources, part.resources);
    d.lights ??= [];
    d.lights.push({
      id: crypto.randomUUID(),
      name: "Luz de " + template.name.toLowerCase(),
      roomId: root.id,
      kind: "spot",
      position: [0, 2.5, 0],
      target: [0, 0, 0],
      kelvin: 3300,
      lumens: template.id === "corridor" ? 700 : 1200,
      range: 8,
      angle: 70,
      enabled: true,
      shadow: true,
    });
    d.views ??= [];
    d.views.push({
      id: crypto.randomUUID(),
      name: template.name,
      roomId: root.id,
      mode: "scene",
      published: true,
      camera: {
        ...part.camera,
        position: [
          part.camera.position[0] + x,
          part.camera.position[1],
          part.camera.position[2] + z,
        ],
        target: [x, 1.2, z],
      },
    });
  }
  for (const id of roots.slice(1)) connectRooms(d, roots[0], id, 0.95);
  const hall = d.nodes.find((n) => n.id === roots[0])!;
  configureRoom(d.nodes, hall.id, {
    ...hall.roomConfig!,
    openings: [
      ...(hall.roomConfig!.openings ?? []),
      {
        id: crypto.randomUUID(),
        wall: "north",
        kind: "door",
        offset: 0.2,
        width: 1,
        height: 2.1,
        sill: 0,
        frame: true,
        glass: false,
      },
    ],
  });
  d.levels = [{ id: "level-0", name: uiText("Planta baja"), elevation: 0 }];
  for (const id of roots) d.nodes.find((n) => n.id === id)!.levelId = "level-0";
  const cache = new AssetCache(storage.readAsset),
    built = await buildScene(d, cache);
  try {
    d.camera = fitCamera(built.group, 1.6);
  } finally {
    built.dispose();
    await cache.dispose();
  }
  return d;
}
