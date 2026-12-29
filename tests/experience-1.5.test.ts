import { describe, expect, it } from "vitest";
import {
  BoxGeometry,
  DataUtils,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  EquirectangularReflectionMapping,
  type Object3D,
} from "three";
import {
  defaultLighting,
  defaultRoom,
  newProject,
  validateProject,
} from "../packages/document";
import { environments } from "../packages/document/environment";
import { exteriorContextRig } from "../packages/scene-core/exterior-context";
import { roomGeometry } from "../packages/scene-core/room-geometry";
import {
  animateLiquidMaterials,
  applyPhysicalMaterial,
  createLiquidNormalMap,
  editableMaterial,
  opticalMaterialPresets,
} from "../packages/scene-core/physical-material";
import {
  LIVE_FINISHES,
  applyLiveFinish,
  currentNodeYawDegrees,
  nudgeNodeLive,
  rotateNodeLive,
  swapFurnitureLive,
} from "../packages/scene-core/live-edit";
import { skyTexture } from "../packages/scene-core/sky-radiance";
import {
  MAX_PLANAR_MIRRORS,
  mirrorRig,
} from "../packages/viewer-runtime/mirrors";

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);

function makeSofaProject() {
  const doc = newProject("Salón 1.5");
  doc.resources[HASH_A] = { name: "sofa-a.glb", bytes: 1024 };
  const room = {
    id: "room-1",
    parentId: null,
    name: "Salón",
    asset: HASH_A,
    path: "",
    matrix: new Matrix4().toArray(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
    roomConfig: defaultRoom,
  };
  const sofa = {
    id: "sofa-1",
    parentId: "room-1",
    name: "Sofá lino",
    asset: HASH_A,
    catalogId: "sofa-modern",
    path: "0",
    matrix: new Matrix4().makeTranslation(0.2, 0, -0.4).toArray(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
  };
  doc.nodes.push(room, sofa);

  const map = new Map<string, Object3D>();
  const roomObj = new Group();
  const sofaMesh = new Mesh(
    new BoxGeometry(2, 0.8, 0.9).translate(0, 0.4, 0),
    new MeshStandardMaterial({ color: "#cccccc" }),
  );
  sofaMesh.position.set(0.2, 0, -0.4);
  roomObj.add(sofaMesh);
  roomObj.updateMatrixWorld(true);
  map.set("room-1", roomObj);
  map.set("sofa-1", sofaMesh);

  return { doc, map };
}

describe("Atelier 3D 1.5: óptica, exteriores y espejos", () => {
  it("construye vidrio arquitectónico físico en ventanas sin bloquear sombras solares", () => {
    const config = {
      ...defaultRoom,
      openings: [
        {
          id: "win-1",
          kind: "window" as const,
          wall: "north",
          width: 1.8,
          height: 1.3,
          offset: 1.2,
          sill: 0.9,
          frame: true,
          glass: true,
        },
      ],
    };
    const wallNode = {
      id: "wall-north",
      parentId: "room-1",
      name: "Pared norte",
      asset: HASH_A,
      path: "",
      matrix: new Matrix4().toArray(),
      visible: true,
      published: true,
      locked: false,
      materials: {},
      surfaceRole: "north" as const,
    };
    const built = roomGeometry(config, wallNode);
    const glass = built.decorations.find((m) => m.name === "Vidrio");
    expect(glass).toBeDefined();
    expect(glass!.castShadow).toBe(false);
    expect(glass!.material).toBeInstanceOf(MeshPhysicalMaterial);
    const mat = glass!.material as MeshPhysicalMaterial;
    expect(mat.transmission).toBeGreaterThanOrEqual(0.85);
    expect(mat.ior).toBeGreaterThanOrEqual(1.5);
  });

  it("aplica y anima superficies líquidas sin depender del DOM", () => {
    const doc = newProject("Agua");
    doc.resources[HASH_A] = { name: "pool.glb", bytes: 512 };
    doc.nodes.push({
      id: "pool",
      parentId: null,
      name: "Estanque",
      asset: HASH_A,
      path: "",
      matrix: new Matrix4().toArray(),
      visible: true,
      published: true,
      locked: false,
      materials: { "0": opticalMaterialPresets.clearWater },
    });
    expect(() => validateProject(doc)).not.toThrow();

    const base = new MeshStandardMaterial({ color: "#ffffff" });
    const upgraded = editableMaterial(base, opticalMaterialPresets.clearWater);
    expect(upgraded).toBeInstanceOf(MeshPhysicalMaterial);
    applyPhysicalMaterial(
      upgraded as MeshStandardMaterial,
      opticalMaterialPresets.clearWater,
    );
    const water = upgraded as MeshPhysicalMaterial;
    expect(water.ior).toBeCloseTo(1.333, 3);
    expect(water.normalMap).not.toBeNull();
    expect(createLiquidNormalMap(32).image.width).toBe(32);

    const group = new Group();
    group.add(new Mesh(new BoxGeometry(1, 0.1, 1), water));
    expect(animateLiquidMaterials(group, 1.5, false)).toBe(true);
    expect(water.normalMap!.offset.x).toBeGreaterThan(0);
    expect(animateLiquidMaterials(group, 2.5, true)).toBe(false);
  });

  it("genera cielo atmosférico equirectangular sensible a día, atardecer y noche", () => {
    const daySky = skyTexture(environments.day, { width: 64 });
    const nightSky = skyTexture(environments.night, { width: 64 });
    expect(daySky.mapping).toBe(EquirectangularReflectionMapping);
    // Rows run top to bottom like an imported HDR; flipY puts the first one overhead.
    expect(daySky.flipY).toBe(true);
    const row = (sky: typeof daySky, y: number) =>
      [0, 1, 2].map((c) =>
        DataUtils.fromHalfFloat(sky.image.data![y * 64 * 4 + c]),
      );
    const [dayZenith, nightZenith] = [row(daySky, 0), row(nightSky, 0)];
    const sum = (rgb: number[]) => rgb[0] + rgb[1] + rgb[2];
    expect(sum(dayZenith)).toBeGreaterThan(sum(nightZenith) * 10);
    expect(dayZenith[2]).toBeGreaterThan(dayZenith[0] * 4);
    const nadir = row(daySky, 31);
    expect(nadir[0]).toBeGreaterThan(nadir[2]);
    daySky.dispose();
    nightSky.dispose();
  });

  it("admite múltiples reflectores planares hasta el presupuesto definido", () => {
    expect(MAX_PLANAR_MIRRORS).toBe(4);
    const root = new Group();
    for (let i = 0; i < 5; i++) {
      const m = new Mesh(new BoxGeometry(1, 2, 0.04));
      m.position.set(i * 2, 1, 0);
      m.userData.atelierMirror = {
        enabled: true,
        axis: "auto",
        reverse: false,
      };
      root.add(m);
    }
    const rig = mirrorRig(root);
    let reflectors = 0;
    root.traverse((o) => {
      if (o.name === "Reflejo planar") reflectors++;
    });
    expect(reflectors).toBe(4);
    rig.dispose();
  });

  it("genera contexto exterior instanciado fuera del perímetro interior y se limpia sin fugas", () => {
    const doc = newProject("Jardín");
    doc.lighting = {
      ...defaultLighting,
      environment: { ...environments.day, sky: true, exteriorContext: "urban" },
    };
    expect(() => validateProject(doc)).not.toThrow();

    const room = new Group();
    room.add(new Mesh(new BoxGeometry(5, 2.7, 4).translate(0, 1.35, 0)));
    room.updateMatrixWorld(true);

    expect(
      exteriorContextRig(room, {
        ...environments.day,
        exteriorContext: "none",
      }),
    ).toBeNull();

    const rig = exteriorContextRig(room, {
      ...environments.day,
      exteriorContext: "urban",
    });
    expect(rig).not.toBeNull();
    const instanced: InstancedMesh[] = [];
    rig!.group.traverse((o) => {
      if (o instanceof InstancedMesh) instanced.push(o);
    });
    // Trunks, crowns, and urban blocks are all instanced render-only meshes.
    expect(instanced.length).toBe(3);
    expect(rig!.group.userData.atelierRuntime).toBe(true);
    rig!.dispose();
  });
});

describe("Atelier 3D 1.5: edición en caliente (VR / recorrido)", () => {
  it("gira, mueve y cambia acabado de un mueble en transacciones atómicas", () => {
    const { doc, map } = makeSofaProject();
    const rotated = rotateNodeLive(doc, "sofa-1", 45, map);
    const sofaNode = rotated.nodes.find((n) => n.id === "sofa-1")!;
    expect(currentNodeYawDegrees(sofaNode)).toBeCloseTo(45, 1);

    const nudged = nudgeNodeLive(rotated, "sofa-1", 0.3, -0.2, map);
    const movedNode = nudged.nodes.find((n) => n.id === "sofa-1")!;
    expect(movedNode.matrix[12]).toBeCloseTo(0.5, 3);
    expect(movedNode.matrix[14]).toBeCloseTo(-0.6, 3);

    const finished = applyLiveFinish(nudged, "sofa-1", "velvet-green", map);
    const mat = finished.nodes.find((n) => n.id === "sofa-1")!.materials["0"];
    const velvet = LIVE_FINISHES.find((f) => f.id === "velvet-green")!;
    expect(mat.color).toBe(velvet.patch.color);
    expect(mat.sheenColor).toBe(velvet.patch.sheenColor);
  });

  it("sustituye una pieza en caliente conservando posición, giro y estancia", () => {
    const { doc, map } = makeSofaProject();
    const rotated = rotateNodeLive(doc, "sofa-1", 30, map);
    const originalMatrix = [
      ...rotated.nodes.find((n) => n.id === "sofa-1")!.matrix,
    ];

    const part = (
      id: string,
      parentId: string | null,
      matrix = new Matrix4(),
    ) => ({
      id,
      parentId,
      name: id,
      asset: HASH_B,
      catalogId: parentId ? undefined : "sofa-leather",
      path: "",
      matrix: matrix.toArray(),
      visible: true,
      published: true,
      locked: false,
      materials: {},
    });
    const { document: swapped, newRootId } = swapFurnitureLive(
      rotated,
      "sofa-1",
      {
        nodes: [
          part("nuevo", null),
          part("escala", "nuevo", new Matrix4().makeScale(2, 2, 2)),
          part("pata", "escala", new Matrix4().makeTranslation(0.4, 0, 0)),
        ],
        resources: { [HASH_B]: { name: "sofa-b.glb", bytes: 2048 } },
      },
    );
    expect(() => validateProject(swapped)).not.toThrow();
    // Catalog models nest their transforms; flattening them scatters the piece.
    const leg = swapped.nodes.find((n) => n.name === "pata")!,
      scale = swapped.nodes.find((n) => n.name === "escala")!;
    expect(leg.parentId).toBe(scale.id);
    expect(scale.parentId).toBe(newRootId);

    const next = swapped.nodes.find((n) => n.id === newRootId)!;
    expect(next.parentId).toBe("room-1");
    expect(next.asset).toBe(HASH_B);
    expect(next.catalogId).toBe("sofa-leather");
    next.matrix.forEach((v, i) => expect(v).toBeCloseTo(originalMatrix[i], 9));
  });
});
