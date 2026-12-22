import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import {
  Box3,
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Ray,
  Vector3,
  type Object3D,
} from "three";
import {
  defaultRoom,
  newProject,
  validateProject,
  type Project,
  type SceneNode,
} from "../packages/document";
import { shareUnchanged } from "../packages/document/share";
import {
  applyLiveChanges,
  commitSession,
  liveChanges,
  redoSession,
  resetSession,
  startSession,
  undoSession,
} from "../packages/document/live-session";
import {
  AssetCache,
  buildScene,
  importNodes,
  loadGLB,
  sceneBuildKey,
  sha256,
} from "../packages/scene-core";
import {
  LIVE_FINISHES,
  applyLiveEdit,
  livePartAt,
  liveFinishesFor,
  liveParts,
  liveTarget,
  swapFurnitureLive,
} from "../packages/scene-core/live-edit";
import { similarItems, type CatalogItem } from "../apps/desktop/src/catalog";
import { glideDuration } from "../packages/viewer-runtime/navigation";
import {
  headingAxes,
  originForHead,
  standForView,
} from "../packages/viewer-runtime/xr-view";
import { Carry } from "../packages/viewer-runtime/xr-carry";

const HASH = "a".repeat(64);
const node = (
  id: string,
  parentId: string | null,
  extra: Partial<SceneNode> = {},
): SceneNode => ({
  id,
  parentId,
  name: id,
  asset: HASH,
  path: "",
  matrix: new Matrix4().toArray(),
  visible: true,
  published: true,
  locked: false,
  materials: {},
  ...extra,
});
/** A 5 x 4 m room with a floor and a sofa made of seats, legs and cushions. */
function living() {
  const doc = newProject("Salón");
  doc.resources[HASH] = { name: "salon.glb", bytes: 1 };
  doc.nodes = [
    node("sala", null, { roomConfig: defaultRoom }),
    node("suelo", "sala", { surfaceRole: "floor" }),
    node("sofa", "sala", {
      catalogId: "sofa",
      matrix: new Matrix4().makeTranslation(0, 0, -1).toArray(),
    }),
    node("Asiento", "sofa"),
    node("Pata_1", "sofa"),
    node("Pata_2", "sofa"),
    node("Cojin", "sofa"),
  ];
  const map = new Map<string, Object3D>(),
    room = new Group(),
    sofa = new Group();
  const mesh = (id: string, name: string, w: number, h: number, d: number) => {
    const m = new Mesh(
      new BoxGeometry(w, h, d).translate(0, h / 2, 0),
      new MeshStandardMaterial({ name }),
    );
    m.userData.atelierId = id;
    map.set(id, m);
    return m;
  };
  room.userData.atelierId = "sala";
  sofa.userData.atelierId = "sofa";
  const floor = mesh("suelo", "parquet", 5, 0.02, 4);
  floor.geometry.translate(0, -0.02, 0);
  floor.userData.surfaceRole = "floor";
  sofa.position.set(0, 0, -1);
  sofa.add(
    mesh("Asiento", "tela", 2, 0.8, 0.9),
    mesh("Pata_1", "nogal", 0.1, 0.2, 0.1),
    mesh("Pata_2", "nogal", 0.1, 0.2, 0.1),
    mesh("Cojin", "rojo", 0.4, 0.4, 0.2),
  );
  room.add(floor, sofa);
  room.updateMatrixWorld(true);
  map.set("sala", room);
  map.set("sofa", sofa);
  return { doc: validateProject(doc), map, room };
}

describe("edición en caliente por partes", () => {
  it("separa tapicería, patas y cojines y viste solo la parte señalada", () => {
    const { doc, map } = living();
    const parts = liveParts(doc, "sofa", map);
    expect(parts.map((p) => [p.key, p.label, p.slots.length])).toEqual([
      ["tela", "Tapicería", 1],
      ["nogal", "Patas", 2],
      ["rojo", "Cojines", 1],
    ]);
    const key = livePartAt({ object: map.get("Pata_2")! }, map);
    const next = applyLiveEdit(
      doc,
      { kind: "finish", nodeId: "Pata_2", finishId: "brass", part: key },
      map,
    );
    const dressed = next.nodes.filter((n) => Object.keys(n.materials).length);
    expect(dressed.map((n) => n.id)).toEqual(["Pata_1", "Pata_2"]);
    // Without a part the action keeps meaning the whole piece.
    const whole = applyLiveEdit(
      doc,
      { kind: "finish", nodeId: "sofa", finishId: "linen" },
      map,
    );
    expect(
      whole.nodes.filter((n) => Object.keys(n.materials).length),
    ).toHaveLength(4);
  });

  it("un acabado sustituye por completo al anterior; un color solo tiñe", () => {
    const { doc, map } = living();
    doc.nodes.find((n) => n.id === "Asiento")!.materials["0"] = {
      surface: "linen",
      color: "#ffffff",
      anisotropy: 0.7,
      supply: {
        sku: "T-1",
        manufacturer: "Taller",
        unit: "ud",
        quantity: 1,
        unitPrice: 90,
      },
    };
    const material = (d: Project) =>
      d.nodes.find((n) => n.id === "Asiento")!.materials["0"];
    const tinted = applyLiveEdit(
      doc,
      { kind: "color", nodeId: "sofa", color: "#355e4b", part: "tela" },
      map,
    );
    expect(material(tinted)).toEqual({
      surface: "linen",
      color: "#355e4b",
      anisotropy: 0.7,
    });
    const leather = applyLiveEdit(
      doc,
      {
        kind: "finish",
        nodeId: "sofa",
        finishId: "cognac-leather",
        part: "tela",
      },
      map,
    );
    expect(material(leather)).toEqual(
      LIVE_FINISHES.find((f) => f.id === "cognac-leather")!.patch,
    );
    expect(material(leather)).not.toHaveProperty("supply");
    const back = applyLiveEdit(
      leather,
      { kind: "restore", nodeId: "sofa", part: "tela" },
      map,
      doc,
    );
    expect(material(back)).toEqual(material(doc));
  });

  it("suelos y paredes aceptan acabados propios pero no se mueven", () => {
    const { doc, map } = living();
    expect(liveTarget(doc, "suelo", map)).toEqual({
      id: "suelo",
      kind: "floor",
      movable: false,
    });
    expect(liveFinishesFor("floor").every((f) => f.patch.tileSize)).toBe(true);
    expect(liveFinishesFor("furniture").some((f) => f.id === "water")).toBe(
      false,
    );
    const next = applyLiveEdit(
      doc,
      { kind: "finish", nodeId: "suelo", finishId: "surface-terrazzo" },
      map,
    );
    expect(
      next.nodes.find((n) => n.id === "suelo")!.materials["0"].surface,
    ).toBe("terrazzo");
    expect(() =>
      applyLiveEdit(doc, { kind: "nudge", nodeId: "suelo", dx: 1, dz: 0 }, map),
    ).toThrow();
  });

  it("todos los acabados pasan el esquema del proyecto y tienen id único", () => {
    const { doc, map } = living();
    expect(new Set(LIVE_FINISHES.map((f) => f.id)).size).toBe(
      LIVE_FINISHES.length,
    );
    for (const f of LIVE_FINISHES)
      expect(() =>
        validateProject(
          applyLiveEdit(
            doc,
            { kind: "finish", nodeId: "sofa", finishId: f.id },
            map,
          ),
        ),
      ).not.toThrow();
  });

  it("girar contra la pared separa el sofá en vez de rechazar el giro", () => {
    const { doc, map } = living();
    const sofa = doc.nodes.find((n) => n.id === "sofa")!;
    sofa.matrix = new Matrix4().makeTranslation(0, 0, -1.5).toArray();
    map.get("sofa")!.position.z = -1.5;
    map.get("sala")!.updateMatrixWorld(true);
    const next = applyLiveEdit(
      doc,
      { kind: "rotate", nodeId: "sofa", deltaDegrees: 90 },
      map,
    );
    const matrix = new Matrix4().fromArray(
      next.nodes.find((n) => n.id === "sofa")!.matrix,
    );
    const bounds = new Box3(
      new Vector3(-1, 0, -0.45),
      new Vector3(1, 0.8, 0.45),
    ).applyMatrix4(matrix);
    expect(bounds.max.z - bounds.min.z).toBeCloseTo(2, 3);
    expect(bounds.min.z).toBeGreaterThanOrEqual(-2.013);
  });

  it("conserva la identidad de lo que no cambia", () => {
    const { doc, map } = living();
    const next = applyLiveEdit(
      doc,
      { kind: "color", nodeId: "sofa", color: "#112233", part: "rojo" },
      map,
    );
    expect(next.camera).toBe(doc.camera);
    expect(next.resources).toBe(doc.resources);
    for (const n of doc.nodes)
      expect(next.nodes.find((o) => o.id === n.id) === n).toBe(
        n.id !== "Cojin",
      );
    expect(shareUnchanged(doc, structuredClone(doc)).nodes).toBe(doc.nodes);
  });
});

describe("acabados sobre la escena viva", () => {
  it("cambia el material sin reconstruir mallas, y la última elección gana", async () => {
    const items = JSON.parse(
      await readFile("public/catalog/manifest.json", "utf8"),
    ).items as CatalogItem[];
    const bytes = await readFile(
      `public/catalog/${items.find((i) => i.id === "kenney-loungeSofa")!.file}`,
    );
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const hash = await sha256(buffer),
      loaded = await loadGLB(buffer),
      doc = newProject("Sofá");
    doc.nodes = importNodes(loaded.root, hash);
    doc.nodes[0].catalogId = "kenney-loungeSofa";
    doc.resources[hash] = { name: "sofa.glb", bytes: buffer.byteLength };
    const cache = new AssetCache(async () => buffer),
      built = await buildScene(doc, cache);
    const parts = liveParts(doc, doc.nodes[0].id, built.map);
    const [first] = parts,
      target = first.slots[0].id,
      mesh = built.map.get(target) as Mesh,
      before = mesh.material,
      geometry = mesh.geometry;
    const pick = (finishId: string) =>
      applyLiveEdit(
        doc,
        { kind: "finish", nodeId: target, finishId, part: first.key },
        built.map,
      );
    const green = pick("velvet-green"),
      brass = pick("brass");
    expect(sceneBuildKey(green)).toBe(sceneBuildKey(doc));
    await Promise.all([
      built.updateMaterials(green),
      built.updateMaterials(brass),
    ]);
    const worn = mesh.material as MeshStandardMaterial;
    expect(worn).not.toBe(before);
    expect(mesh.geometry).toBe(geometry);
    expect("#" + worn.color.getHexString()).toBe("#c5a15a");
    expect(worn.metalness).toBe(1);
    // The rest of the piece keeps the very same material objects.
    const other = built.map.get(parts[1].slots[0].id) as Mesh,
      untouched = other.material;
    expect(await built.updateMaterials(doc)).toBe(1);
    expect(other.material).toBe(untouched);
    expect(await built.updateMaterials(doc)).toBe(0);
    // Part names must survive the change, or the second edit finds nothing.
    expect(liveParts(doc, doc.nodes[0].id, built.map)).toEqual(parts);
    built.dispose();
    await cache.dispose();
  });

  it("cada modelo sin texturas del catálogo entra a su tamaño real al sustituir", async () => {
    const items = JSON.parse(
      await readFile("public/catalog/manifest.json", "utf8"),
    ).items as CatalogItem[];
    let checked = 0;
    for (const item of items.filter((i) => i.id.startsWith("kenney-"))) {
      const file = await readFile(`public/catalog/${item.file}`);
      const buffer = file.buffer.slice(
        file.byteOffset,
        file.byteOffset + file.byteLength,
      ) as ArrayBuffer;
      const hash = await sha256(buffer),
        loaded = await loadGLB(buffer);
      const base = newProject("Cambio");
      base.resources[HASH] = { name: "vieja.glb", bytes: 1 };
      base.nodes = [
        node("vieja", null, {
          catalogId: "vieja",
          matrix: new Matrix4().makeTranslation(1, 0, 2).toArray(),
        }),
      ];
      const { document: next, newRootId } = swapFurnitureLive(base, "vieja", {
        nodes: importNodes(loaded.root, hash),
        resources: { [hash]: { name: item.name, bytes: buffer.byteLength } },
      });
      expect(newRootId).toBe("vieja");
      const cache = new AssetCache(async () => buffer),
        built = await buildScene(validateProject(next), cache),
        size = new Box3()
          .setFromObject(built.group)
          .getSize(new Vector3())
          .toArray();
      size.forEach((v, axis) =>
        expect(Math.abs(v - item.dimensions[axis]), item.id).toBeLessThan(0.02),
      );
      built.dispose();
      await cache.dispose();
      checked++;
    }
    expect(checked).toBeGreaterThan(50);
  }, 60000);

  it("propone sofás para un sofá, no alfombras", async () => {
    const items = JSON.parse(
      await readFile("public/catalog/manifest.json", "utf8"),
    ).items as CatalogItem[];
    const sofa = items.find((i) => i.id === "sheenwoodleathersofa")!;
    const options = similarItems(items, sofa);
    expect(options.slice(0, 4).every((i) => /sof/i.test(i.name))).toBe(true);
    expect(options.some((i) => /alfombra/i.test(i.name))).toBe(false);
  });
});

describe("visita con historial y vuelta al proyecto", () => {
  it("deshace, rehace y descarta como pasos de un mismo historial", () => {
    const { doc, map } = living();
    const edit = (color: string) =>
      applyLiveEdit(doc, { kind: "color", nodeId: "sofa", color }, map);
    let s = startSession(doc);
    s = commitSession(s, edit("#111111"));
    s = commitSession(s, edit("#222222"));
    const second = s.doc;
    s = undoSession(undoSession(s));
    expect(s.doc).toBe(doc);
    expect(undoSession(s)).toBe(s);
    s = redoSession(redoSession(s));
    expect(s.doc).toBe(second);
    s = resetSession(s);
    expect(s.doc).toBe(doc);
    expect(undoSession(s).doc).toBe(second);
  });

  it("exporta solo lo cambiado y lo aplica respetando bloqueos y texturas", () => {
    const { doc, map } = living();
    let next = applyLiveEdit(
      doc,
      { kind: "color", nodeId: "sofa", color: "#123456", part: "tela" },
      map,
    );
    next = applyLiveEdit(
      next,
      { kind: "nudge", nodeId: "sofa", dx: 0.2, dz: 0 },
      map,
    );
    const changes = JSON.parse(JSON.stringify(liveChanges(doc, next)));
    expect(changes.nodes.map((n: { id: string }) => n.id)).toEqual([
      "sofa",
      "Asiento",
    ]);
    const project = structuredClone(doc);
    project.nodes.find((n) => n.id === "Asiento")!.materials["0"] = {
      surface: "linen",
      roughness: 0.9,
    };
    const result = applyLiveChanges(project, changes);
    expect(result).toMatchObject({ applied: 2, skipped: [] });
    expect(
      result.document.nodes.find((n) => n.id === "Asiento")!.materials["0"],
    ).toEqual({ surface: "linen", roughness: 0.9, color: "#123456" });
    project.nodes.find((n) => n.id === "sofa")!.locked = true;
    expect(applyLiveChanges(project, changes).skipped).toEqual(["sofa"]);
    expect(() => applyLiveChanges({ ...project, id: "otro" }, changes)).toThrow(
      /otro proyecto/,
    );
    expect(() => applyLiveChanges(project, { nodes: [] })).toThrow();
  });
});

describe("cámaras y manos en VR", () => {
  it("deja la cabeza, no el origen de la sala, en la cámara pedida", () => {
    const turned = new Quaternion().setFromAxisAngle(
      new Vector3(0, 1, 0),
      Math.PI / 2,
    );
    const head = {
      position: { x: 0.6, y: 1.7, z: 0.5 },
      orientation: turned,
    };
    const stand = new Vector3(2, 0.3, -1),
      { origin, yaw } = originForHead(head, stand, 0.4);
    const up = new Vector3(0, 1, 0);
    const eye = new Vector3(0.6, 1.7, 0.5).applyAxisAngle(up, yaw).add(origin);
    expect(eye.x).toBeCloseTo(2, 9);
    expect(eye.y).toBeCloseTo(2, 9);
    expect(eye.z).toBeCloseTo(-1, 9);
    const facing = new Vector3(0, 0, -1)
      .applyQuaternion(turned)
      .applyAxisAngle(up, yaw);
    expect(Math.atan2(-facing.x, -facing.z)).toBeCloseTo(0.4, 9);
  });

  it("aterriza de pie en el suelo aunque la cámara flote fuera de la estancia", () => {
    const { doc, map, room } = living();
    const { stand, yaw } = standForView(
      room,
      map,
      doc,
      { camera: { position: [6, 5, 7], target: [0, 0.5, -1], fov: 40 } },
      1.6,
    );
    expect(stand.y).toBeCloseTo(0, 3);
    expect(Math.abs(stand.x)).toBeLessThanOrEqual(2.5);
    expect(Math.abs(stand.z)).toBeLessThanOrEqual(2);
    // Facing the target: towards -X and -Z from the near corner.
    expect(Math.sin(yaw)).toBeGreaterThan(0);
    expect(Math.cos(yaw)).toBeGreaterThan(0);
  });

  it("los empujes siguen los ejes de la sala más cercanos a la mirada", () => {
    const { ahead, right } = headingAxes(new Vector3(0.3, 0, -0.95));
    expect(ahead.toArray()).toEqual([0, 0, -1].map((v) => expect.closeTo(v)));
    expect(right.toArray()).toEqual([1, 0, 0].map((v) => expect.closeTo(v)));
  });

  it("una pieza en la mano sigue al puntero y nunca atraviesa la pared", () => {
    const { doc, map } = living();
    const grabbed = new Vector3(0, 0.5, -0.55);
    const from = new Vector3(0, 1.4, 1.5);
    const carry = new Carry(doc, map, "sofa", grabbed);
    const aim = (x: number, z: number) =>
      new Ray(from, new Vector3(x, 0.5, z).sub(from).normalize());
    for (let i = 0; i < 60; i++) carry.update(aim(0.4, -0.35), 1 / 72);
    const free = carry.result()!;
    expect(free.position[0]).toBeCloseTo(0.4, 2);
    expect(free.position[2]).toBeCloseTo(-0.8, 2);
    let bumped = false;
    for (let i = 0; i < 120; i++)
      bumped = carry.update(aim(0.4, -4), 1 / 72) || bumped;
    expect(bumped).toBe(true);
    expect(carry.result()!.position[2]).toBeGreaterThanOrEqual(-1.563);
    const placed = applyLiveEdit(
      doc,
      { kind: "place", nodeId: "sofa", ...carry.result()! },
      map,
    );
    expect(() => validateProject(placed)).not.toThrow();
    carry.cancel();
    expect(map.get("sofa")!.matrix.elements[14]).toBeCloseTo(-1, 9);
    expect(new Carry(doc, map, "sofa", grabbed).result()).toBeNull();
  });

  it("los trayectos largos duran más, con tope", () => {
    expect(glideDuration(0)).toBe(360);
    expect(glideDuration(3)).toBeGreaterThan(glideDuration(1));
    expect(glideDuration(100)).toBe(1300);
  });
});
