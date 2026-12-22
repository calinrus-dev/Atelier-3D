import { resolveMeasurements } from "../document/dimensions";
import { t as uiText } from "../i18n";
import { cloneData } from "../document/clone";
import { applyTextureMaps } from "./material-textures";
import { isIFCSurface, projectIFCGeometry, syncIFCUV } from "./ifc-material-uv";
import { visualMaterialEdits } from "../document/material-commands";
import { unpackMedia } from "./media-resource";
import { parseEnvironment, setEnvironmentTexture } from "./environment-texture";
import { attachLightmaps } from "./lightmaps";
import { bakeInput } from "../document/bake";
import { editableMaterial, applyPhysicalMaterial } from "./physical-material";
import { stairGeometry } from "./stairs";
import { sharedWalls, roomSharedSpans } from "./shared-walls";
import {
  Box3,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  SpotLight,
  DirectionalLight,
  Object3D,
  Texture,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { Project, SceneNode, MaterialEdit } from "../document";
import { commercialSchema, sourceInfoSchema } from "../document/commercial";
import { behaviorSchema } from "../document/behavior";
import { mirrorSchema } from "../document/mirror";
import { applySurface } from "./surfaces";
import { roomGeometry } from "./room-geometry";
import { accelerateScene } from "./spatial-index";
import { sceneLights, disposeSceneShadows } from "./scene-lights";

export type Resolver = (hash: string) => Promise<ArrayBuffer>;
export interface LoadedAsset {
  root: Group;
  warnings: string[];
}
const supported = new Set([
  "KHR_materials_unlit",
  "KHR_materials_clearcoat",
  "KHR_materials_transmission",
  "KHR_materials_volume",
  "KHR_materials_ior",
  "KHR_materials_specular",
  "KHR_materials_sheen",
  "KHR_materials_emissive_strength",
  "KHR_materials_iridescence",
  "KHR_materials_anisotropy",
  "KHR_texture_transform",
  "KHR_mesh_quantization",
  "EXT_meshopt_compression",
  "EXT_texture_webp",
  "KHR_lights_punctual",
]);
export function inspectGLB(buffer: ArrayBuffer) {
  const v = new DataView(buffer);
  if (
    buffer.byteLength < 20 ||
    v.getUint32(0, true) !== 0x46546c67 ||
    v.getUint32(4, true) !== 2 ||
    v.getUint32(8, true) !== buffer.byteLength ||
    v.getUint32(16, true) !== 0x4e4f534a
  )
    throw Error(uiText("GLB 2.0 inválido o incompleto"));
  const length = v.getUint32(12, true);
  if (length + 20 > buffer.byteLength) throw Error(uiText("JSON truncado"));
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, length)),
  ) as {
    extensionsRequired?: string[];
    extensionsUsed?: string[];
    buffers?: { uri?: string }[];
    images?: { uri?: string }[];
    nodes?: { matrix?: number[]; name?: string }[];
    skins?: unknown[];
    animations?: unknown[];
  };
  for (const ext of json.extensionsRequired ?? [])
    if (!supported.has(ext))
      throw Error(uiText("Extensión requerida no soportada: {0}", [ext]));
  if (
    [...(json.buffers ?? []), ...(json.images ?? [])].some(
      (r) => r.uri && !r.uri.startsWith("data:"),
    )
  )
    throw Error(
      uiText(
        "Este GLB tiene dependencias externas. Integra sus texturas antes de importarlo.",
      ),
    );
  if ((json.nodes?.length ?? 0) > 10000)
    throw Error(uiText("Límite de 10.000 nodos"));
  if (json.skins?.length || json.animations?.length)
    throw Error(
      uiText(
        "Esta versión edita escenas estáticas; skins y animaciones aún no se admiten.",
      ),
    );
  return json;
}
export async function loadGLB(buffer: ArrayBuffer): Promise<LoadedAsset> {
  const json = inspectGLB(buffer);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(buffer, "");
  const visit = (node: Object3D, path: string, depth: number) => {
    if (depth > 100) throw Error(uiText("Jerarquía demasiado profunda"));
    node.userData.atelierPath = path;
    const assoc = gltf.parser.associations.get(node);
    if (assoc?.nodes !== undefined) {
      node.userData.sourceNode = assoc.nodes;
      const definition = json.nodes?.[assoc.nodes];
      if (definition?.name) node.name = definition.name;
      const authored = definition?.matrix;
      if (authored) {
        node.matrix.fromArray(authored);
        node.matrixAutoUpdate = false;
      }
    }
    node.children.forEach((c, i) =>
      visit(c, path ? `${path}/${i}` : `${i}`, depth + 1),
    );
  };
  visit(gltf.scene, "", 0);
  gltf.scene.updateMatrixWorld(true);
  return {
    root: gltf.scene,
    warnings: (json.extensionsUsed ?? [])
      .filter((e) => !supported.has(e))
      .map((e) => `Extensión opcional sin soporte: ${e}`),
  };
}
export function nodeAt(root: Object3D, path: string) {
  return path
    ? path
        .split("/")
        .reduce<Object3D | undefined>((n, i) => n?.children[Number(i)], root)
    : root;
}
export function importNodes(
  root: Object3D,
  asset: string,
  preserveIds = false,
): SceneNode[] {
  const nodes: SceneNode[] = [];
  const walk = (o: Object3D, parentId: string | null) => {
    const id =
      preserveIds && typeof o.userData.atelierId === "string"
        ? o.userData.atelierId
        : crypto.randomUUID();
    if (o.matrixAutoUpdate) o.updateMatrix();
    nodes.push({
      id,
      parentId,
      name: o.name || "Grupo",
      asset,
      path: o.userData.atelierPath ?? "",
      sourceNode: o.userData.sourceNode,
      sourceKey: [
        o.userData.atelierSourceId,
        o.userData.GlobalId,
        o.userData.globalId,
        o.userData.uuid,
        o.userData.atelierId,
      ].find((v) => typeof v === "string" && v.length > 0 && v.length <= 360),
      sourceKind: o.type,
      behavior: behaviorSchema.safeParse(o.userData.atelierBehavior).data,
      mirror: mirrorSchema.safeParse(o.userData.atelierMirror).data,
      commercial: commercialSchema.safeParse(o.userData.commercial).data,
      sourceInfo: sourceInfoSchema.safeParse(o.userData.sourceInfo).data,
      matrix: o.matrix.toArray(),
      visible: o.visible,
      published: true,
      locked: false,
      materials: {},
    });
    o.children.forEach((c) => walk(c, id));
  };
  walk(root, null);
  return nodes;
}
export async function sha256(buffer: ArrayBuffer) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)),
  )
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export class AssetCache {
  private entries = new Map<string, Promise<LoadedAsset>>();
  constructor(public resolve: Resolver) {}
  get(hash: string) {
    let p = this.entries.get(hash);
    if (!p) {
      p = this.resolve(hash).then(loadGLB);
      this.entries.set(hash, p);
    }
    return p;
  }
  async dispose() {
    for (const p of this.entries.values()) {
      try {
        disposeSource((await p).root);
      } catch {
        /* failed loads own no GPU resources */
      }
    }
    this.entries.clear();
  }
}
export function disposeSource(root: Object3D) {
  const textures = new Set<Texture>();
  const geometries = new Set<Mesh["geometry"]>();
  const materials = new Set<
    Mesh["material"] extends infer _T ? import("three").Material : never
  >();
  root.traverse((n) => {
    if (n instanceof Mesh) {
      geometries.add(n.geometry);
      for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
        materials.add(m);
        Object.values(m).forEach((t) => {
          if (t instanceof Texture) textures.add(t);
        });
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}
export function applyMaterial(
  mesh: Mesh,
  slot: number,
  edit: MaterialEdit,
  owned?: Texture[],
) {
  const materials = Array.isArray(mesh.material)
    ? mesh.material
    : [mesh.material];
  const m = materials[slot];
  if (m instanceof MeshStandardMaterial) {
    applySurface(m, edit.surface, edit, owned);
    applyPhysicalMaterial(m, edit);
    if (edit.color) m.color.set(edit.color);
    if (edit.roughness !== undefined) m.roughness = edit.roughness;
    if (edit.metalness !== undefined) m.metalness = edit.metalness;
  } else if (m && "color" in m && edit.color)
    (m.color as Color).set(edit.color);
}
/** Author edits plus the chosen colour/material variants that reach one node. */
function materialSignature(doc: Project, n: SceneNode, applyOptions: boolean) {
  const variants = applyOptions
    ? doc.options.flatMap((op) => {
        if (
          op.nodeId !== n.id ||
          op.kind === "visibility" ||
          op.kind === "model"
        )
          return [];
        const val = op.values.find(
          (v) => v.id === (doc.selections[op.id] ?? op.initial),
        );
        return val ? [[op.slot, val.color, val.roughness, val.metalness]] : [];
      })
    : [];
  return JSON.stringify([visualMaterialEdits(n.materials), variants]);
}
function needsProjectedUV(mesh: Mesh, edits: [string, MaterialEdit][]) {
  return (
    !mesh.geometry.hasAttribute("uv") &&
    isIFCSurface(mesh) &&
    edits.some(
      ([, edit]) =>
        (edit.surface && edit.surface !== "original") ||
        (edit.anisotropy ?? 0) > 0 ||
        Object.keys(edit.maps ?? {}).length > 0,
    )
  );
}
export async function buildScene(
  doc: Project,
  cache: AssetCache,
  applyOptions = true,
) {
  const group = new Group();
  group.userData.measurements = resolveMeasurements(doc).filter(
    (m) => m.status === "ok",
  );
  const shared = sharedWalls(doc);
  const map = new Map<string, Object3D>();
  const owned: import("three").Material[] = [];
  const ownedTextures: Texture[] = [];
  const ownedGeometry: Mesh["geometry"][] = [];
  /** What each mesh currently wears, so one finish can change without a rebuild. */
  const dressed = new Map<
    string,
    {
      signature: string;
      materials: import("three").Material[];
      textures: Texture[];
    }
  >();
  let disposeLights = () => {},
    disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    disposeLights();
    disposeSceneShadows(group);
    for (const look of dressed.values()) {
      look.materials.forEach((m) => m.dispose());
      look.textures.forEach((t) => t.dispose());
    }
    owned.forEach((m) => m.dispose());
    ownedTextures.forEach((t) => t.dispose());
    ownedGeometry.forEach((g) => g.dispose());
  };
  try {
    const hdrAsset = doc.lighting?.environment?.hdrAsset;
    if (hdrAsset) {
      const texture = parseEnvironment(
        unpackMedia(await cache.resolve(hdrAsset), "image/vnd.radiance"),
      );
      setEnvironmentTexture(group, texture);
      ownedTextures.push(texture);
    }
    for (const hash of new Set(doc.nodes.map((n) => n.asset)))
      await cache.get(hash);
    for (const n of doc.nodes) {
      const source = nodeAt((await cache.get(n.asset)).root, n.path);
      if (!source) throw Error(uiText("No se encuentra el nodo {0}", [n.name]));
      const o = source.clone(false);
      o.name = n.name;
      o.userData = {
        atelierId: n.id,
        surfaceRole: n.surfaceRole,
        collisionMode: n.collisionMode ?? (n.catalogId ? "solid" : undefined),
        walkable: n.walkable ?? (n.catalogId ? false : undefined),
        referenceImage: n.referenceImage,
        roomConfig: n.roomConfig,
        stairs: n.stairs,
        commercial: n.commercial,
        sourceInfo: n.sourceInfo,
        atelierBehavior: n.behavior,
        atelierMirror: n.mirror,
        atelierBaseMatrix: n.matrix,
        atelierLight: source.userData.atelierLight,
      };
      o.matrix.fromArray(n.matrix);
      o.matrixAutoUpdate = false;
      o.visible = n.visible;
      if (
        o instanceof PointLight ||
        o instanceof SpotLight ||
        o instanceof DirectionalLight
      ) {
        o.castShadow = source.userData.atelierShadow === true;
        o.userData.atelierShadow = o.castShadow;
        o.shadow.mapSize.set(512, 512);
        o.shadow.normalBias = 0.015;
        o.shadow.bias = -0.0001;
        o.shadow.camera.near = 0.05;
        if (o instanceof SpotLight || o instanceof DirectionalLight) {
          o.target.position.set(0, 0, -1);
          o.add(o.target);
        }
      }
      if (o instanceof Mesh) {
        if (n.stairs) {
          o.geometry = stairGeometry(n.stairs);
          ownedGeometry.push(o.geometry);
        }
        const room = doc.nodes.find((r) => r.id === n.parentId)?.roomConfig;
        if (
          !n.geometryBaked &&
          room &&
          n.surfaceRole &&
          n.surfaceRole !== "wall" &&
          n.surfaceRole !== "door" &&
          n.surfaceRole !== "stairs" &&
          (room.cells ||
            room.slabOpenings?.length ||
            room.openings?.length ||
            shared.some((w) => w.rooms.includes(n.parentId!)))
        ) {
          const prepared = {
            ...room,
            openings: room.openings?.map((o) => ({
              ...o,
              owner:
                !o.link ||
                !doc.nodes.some(
                  (r) =>
                    r.id < n.parentId! &&
                    r.roomConfig?.openings?.some((p) => p.link === o.link),
                ),
            })),
          };
          const generated = roomGeometry(
            prepared,
            n,
            roomSharedSpans(shared, n.parentId!),
          );
          o.geometry = generated.geometry;
          ownedGeometry.push(o.geometry);
          for (const decoration of generated.decorations) {
            o.add(decoration);
            ownedGeometry.push(decoration.geometry);
            owned.push(
              ...(Array.isArray(decoration.material)
                ? decoration.material
                : [decoration.material]),
            );
          }
        }
        const mats = (
          Array.isArray(o.material) ? o.material : [o.material]
        ).map((m, i) => editableMaterial(m, n.materials[String(i)]));
        const look = {
          signature: materialSignature(doc, n, applyOptions),
          materials: mats,
          textures: [] as Texture[],
        };
        dressed.set(n.id, look);
        o.material = Array.isArray(o.material) ? mats : mats[0];
        if (n.referenceImage) {
          let owner: SceneNode | undefined = n;
          while (owner && !owner.referenceSettings && owner.parentId)
            owner = doc.nodes.find((p) => p.id === owner?.parentId);
          const settings = owner?.referenceSettings;
          if (settings)
            for (const material of mats) {
              material.transparent = true;
              material.opacity = settings.opacity;
              material.depthWrite = false;
            }
        }
        o.castShadow = o.receiveShadow = true;
        Object.entries(n.materials).forEach(([s, e]) =>
          applyMaterial(o, Number(s), e, look.textures),
        );
      }
      map.set(n.id, o);
    }
    for (const n of doc.nodes)
      (n.parentId ? map.get(n.parentId)! : group).add(map.get(n.id)!);
    group.updateMatrixWorld(true);
    for (const n of doc.nodes) {
      const edits = Object.entries(n.materials);
      if (!edits.length) continue;
      const mesh = map.get(n.id);
      if (!(mesh instanceof Mesh)) continue;
      if (needsProjectedUV(mesh, edits)) {
        mesh.geometry = projectIFCGeometry(mesh);
        ownedGeometry.push(mesh.geometry);
      }
      for (const [slot, edit] of edits)
        await applyTextureMaps(
          mesh,
          Number(slot),
          edit,
          cache.resolve,
          dressed.get(n.id)!.textures,
        );
    }
    // Architectural UV coordinates are in metres, so a 60 cm tile stays 60 cm
    // after resizing the room. Imported furniture retains its authored UVs.
    for (const n of doc.nodes.filter(
      (n) => n.surfaceRole && !n.geometryBaked,
    )) {
      const o = map.get(n.id);
      if (!(o instanceof Mesh)) continue;
      if (!ownedGeometry.includes(o.geometry)) {
        o.geometry = o.geometry.clone();
        ownedGeometry.push(o.geometry);
      }
      const p = o.geometry.getAttribute("position"),
        normal = o.geometry.getAttribute("normal"),
        uv = o.geometry.getAttribute("uv");
      if (!uv || !normal) continue;
      const scale = new Vector3().setFromMatrixScale(o.matrixWorld);
      for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(normal.getX(i)),
          ay = Math.abs(normal.getY(i));
        const u = ax > 0.5 ? p.getZ(i) * scale.z : p.getX(i) * scale.x;
        const v = ay > 0.5 ? p.getZ(i) * scale.z : p.getY(i) * scale.y;
        uv.setXY(i, u, v);
      }
      uv.needsUpdate = true;
    }
    const usedAssets = new Set(doc.nodes.map((n) => n.asset));
    group.userData.credits = [...usedAssets].flatMap(
      (h) => doc.resources[h]?.credits ?? [],
    );
    if (applyOptions)
      for (const op of doc.options) {
        const val = op.values.find(
          (v) => v.id === (doc.selections[op.id] ?? op.initial),
        );
        const node = map.get(op.nodeId);
        if (!val || !node) continue;
        if (op.kind === "visibility") node.visible = val.visible ?? true;
        else if (op.kind === "model") {
          for (const id of val.hideNodes ?? []) {
            const target = map.get(id);
            if (target) target.visible = false;
          }
          for (const id of val.showNodes ?? []) {
            const target = map.get(id);
            if (target) target.visible = true;
          }
        } else if (node instanceof Mesh) applyMaterial(node, op.slot, val);
      }
    disposeLights = sceneLights(doc, group, map);
    const lightmapsApplied =
      applyOptions && (await attachLightmaps(doc, cache, map, ownedGeometry));
    group.userData.lightmapsApplied = lightmapsApplied;
    group.traverse((o) => {
      o.userData.atelierPhysicalVisible = o.visible;
    });
    accelerateScene(group);
    group.updateMatrixWorld(true);
    /** Re-dress only the meshes whose finish changed. Every new look is prepared
     * apart from the live meshes and all are swapped in one step, so a headset
     * never shows a half-dressed piece. */
    const dress = async (
      next: Project,
      prepare?: (looks: Object3D) => Promise<void>,
    ) => {
      const pending: {
        node: SceneNode;
        mesh: Mesh;
        scratch: Mesh;
        signature: string;
        materials: import("three").Material[];
        textures: Texture[];
      }[] = [];
      const discard = () => {
        for (const look of pending) {
          look.materials.forEach((m) => m.dispose());
          look.textures.forEach((t) => t.dispose());
        }
      };
      try {
        for (const n of next.nodes) {
          const mesh = map.get(n.id),
            look = dressed.get(n.id);
          if (!(mesh instanceof Mesh) || !look) continue;
          const signature = materialSignature(next, n, applyOptions);
          if (signature === look.signature) continue;
          const source = nodeAt((await cache.get(n.asset)).root, n.path);
          if (!(source instanceof Mesh)) continue;
          const edits = Object.entries(n.materials);
          const materials = (
            Array.isArray(source.material) ? source.material : [source.material]
          ).map((m: import("three").Material, i: number) =>
            editableMaterial(m, n.materials[String(i)]),
          );
          const textures: Texture[] = [];
          const scratch = new Mesh(
            mesh.geometry,
            Array.isArray(source.material) ? materials : materials[0],
          );
          pending.push({
            node: n,
            mesh,
            scratch,
            signature,
            materials,
            textures,
          });
          scratch.name = mesh.name;
          scratch.castShadow = mesh.castShadow;
          scratch.receiveShadow = mesh.receiveShadow;
          if (needsProjectedUV(mesh, edits)) {
            mesh.geometry = projectIFCGeometry(mesh);
            ownedGeometry.push(mesh.geometry);
            scratch.geometry = mesh.geometry;
            accelerateScene(mesh);
          }
          for (const [slot, edit] of edits)
            applyMaterial(scratch, Number(slot), edit, textures);
          for (const [slot, edit] of edits)
            await applyTextureMaps(
              scratch,
              Number(slot),
              edit,
              cache.resolve,
              textures,
            );
          if (!applyOptions) continue;
          for (const op of next.options) {
            if (
              op.nodeId !== n.id ||
              op.kind === "visibility" ||
              op.kind === "model"
            )
              continue;
            const val = op.values.find(
              (v) => v.id === (next.selections[op.id] ?? op.initial),
            );
            if (val) applyMaterial(scratch, op.slot, val);
          }
        }
        if (pending.length && prepare) {
          const looks = new Group();
          for (const { scratch } of pending) looks.add(scratch);
          await prepare(looks);
        }
      } catch (error) {
        discard();
        throw error;
      }
      if (disposed) {
        discard();
        return 0;
      }
      for (const { node, mesh, scratch, signature, ...look } of pending) {
        const previous = dressed.get(node.id)!;
        look.materials.forEach((material, i) => {
          const before = previous.materials[i];
          // Per-scene state that does not belong to the finish.
          if (before && node.referenceImage) {
            material.transparent = before.transparent;
            material.opacity = before.opacity;
            material.depthWrite = before.depthWrite;
          }
        });
        mesh.material = scratch.material;
        dressed.set(node.id, { signature, ...look });
        previous.materials.forEach((m) => m.dispose());
        previous.textures.forEach((t) => t.dispose());
      }
      return pending.length;
    };
    let running: Promise<number> | null = null,
      queued: Parameters<typeof dress> | null = null;
    /** Latest document wins: quick taps through a palette never pile up. */
    const updateMaterials = (
      next: Project,
      prepare?: (looks: Object3D) => Promise<void>,
    ): Promise<number> => {
      queued = [next, prepare];
      running ??= (async () => {
        let total = 0;
        try {
          while (queued && !disposed) {
            const work = queued;
            queued = null;
            try {
              total += await dress(...work);
            } catch (error) {
              // A newer choice supersedes the one that failed.
              if (!queued) throw error;
            }
          }
        } finally {
          running = null;
        }
        return total;
      })();
      return running;
    };
    return {
      group,
      map,
      dispose,
      updateMaterials,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
/** Only geometry, assets, lights or hierarchy need new GPU objects. Finishes and
 * chosen variants are applied in place by updateMaterials.
 * `litBy` is the bakeInput the current lightmaps belong to: leaving or returning
 * to it rebuilds once, and further edits of an already unlit scene do not. */
export function sceneBuildKey(doc: Project, litBy?: string) {
  return JSON.stringify({
    hdrAsset: doc.lighting?.environment?.hdrAsset,
    bake: doc.bake,
    bakeInput: doc.bake
      ? litBy === undefined
        ? bakeInput(doc)
        : bakeInput(doc) === litBy
      : undefined,
    nodes: doc.nodes.map((n) => ({
      id: n.id,
      parentId: n.parentId,
      asset: n.asset,
      path: n.path,
      surfaceRole: n.surfaceRole,
      roomConfig: n.roomConfig,
      referenceSettings: n.referenceSettings,
      matrix: n.surfaceRole || n.roomConfig ? n.matrix : undefined,
    })),
    lights: doc.lights,
    options: doc.options,
    credits: Object.entries(doc.resources).map(([h, r]) => [h, r.credits]),
  });
}
export function syncSceneState(
  doc: Project,
  built: { map: Map<string, Object3D>; group: Group },
) {
  built.group.userData.measurements = resolveMeasurements(doc).filter(
    (m) => m.status === "ok",
  );
  for (const n of doc.nodes) {
    const o = built.map.get(n.id);
    if (!o) continue;
    o.matrix.fromArray(n.matrix);
    o.matrixAutoUpdate = false;
    o.name = n.name;
    o.visible = n.visible;
    o.userData.roomConfig = n.roomConfig;
    o.userData.surfaceRole = n.surfaceRole;
    o.userData.collisionMode =
      n.collisionMode ?? (n.catalogId ? "solid" : undefined);
    o.userData.walkable = n.walkable ?? (n.catalogId ? false : undefined);
    o.userData.referenceImage = n.referenceImage;
    o.userData.commercial = n.commercial;
    o.userData.sourceInfo = n.sourceInfo;
    o.userData.atelierBehavior = n.behavior;
    o.userData.atelierMirror = n.mirror;
    o.userData.atelierBaseMatrix = n.matrix;
  }
  for (const op of doc.options) {
    const val = op.values.find(
      (v) => v.id === (doc.selections[op.id] ?? op.initial),
    );
    const o = built.map.get(op.nodeId);
    if (!val || !o) continue;
    if (op.kind === "visibility") o.visible = val.visible ?? true;
    if (op.kind === "model") {
      for (const id of val.hideNodes ?? []) {
        const target = built.map.get(id);
        if (target) target.visible = false;
      }
      for (const id of val.showNodes ?? []) {
        const target = built.map.get(id);
        if (target) target.visible = true;
      }
    }
  }
  built.group.traverse((o) => {
    if (built.map.get(o.userData.atelierId) === o)
      o.userData.atelierPhysicalVisible = o.visible;
  });
  built.group.updateMatrixWorld(true);
  for (const object of built.map.values())
    if (object instanceof Mesh) syncIFCUV(object);
}
/** Isolation is temporary view state. Restore the exact resolved visibility,
 * including hidden model alternatives, when leaving or switching isolation. */
export function isolateScene(root: Object3D, selected: Object3D | Object3D[]) {
  const related = new Set<Object3D>();
  for (const object of Array.isArray(selected) ? selected : [selected]) {
    object.traverse((o) => related.add(o));
    let ancestor: Object3D | null = object;
    while (ancestor) {
      related.add(ancestor);
      ancestor = ancestor.parent;
    }
  }
  const previous = new Map<Object3D, boolean>();
  root.traverse((o) => {
    if (!related.has(o)) {
      previous.set(o, o.visible);
      o.visible = false;
    }
  });
  return () =>
    previous.forEach((visible, object) => {
      object.visible = visible;
    });
}
export function extractWorld(root: Group, ids: Set<string>) {
  root.updateMatrixWorld(true);
  const result = new Group();
  result.userData.credits = cloneData(root.userData.credits ?? []);
  root.traverse((o) => {
    if (!ids.has(o.userData.atelierId)) return;
    let p = o.parent;
    while (p && p !== root) {
      if (ids.has(p.userData.atelierId)) return;
      p = p.parent;
    }
    const clone = cloneWithoutRuntime(o);
    clone.matrix.copy(o.matrixWorld);
    clone.matrixAutoUpdate = false;
    result.add(clone);
  });
  result.updateMatrixWorld(true);
  return result;
}
export async function exportGLB(root: Object3D, onlyVisible = false) {
  const clone = cloneWithoutRuntime(root);
  const result = await new GLTFExporter().parseAsync(clone, {
    binary: true,
    onlyVisible,
    trs: false,
  });
  if (!(result instanceof ArrayBuffer))
    throw Error(uiText("Exportación GLB inválida"));
  inspectGLB(result);
  return result;
}
export function cloneWithoutRuntime(root: Object3D): Object3D {
  const clone = root.clone(false);
  for (const child of root.children)
    if (!child.userData.atelierRuntime) clone.add(cloneWithoutRuntime(child));
  return clone;
}
export function localBounds(object: Object3D) {
  const clone = object.clone(true);
  clone.matrix.identity();
  clone.matrixAutoUpdate = false;
  clone.updateMatrixWorld(true);
  return new Box3().setFromObject(clone);
}
export function localDimensions(object: Object3D) {
  return localBounds(object).getSize(new Vector3());
}
export function hasShear(matrix: Matrix4) {
  const x = new Vector3().setFromMatrixColumn(matrix, 0).normalize(),
    y = new Vector3().setFromMatrixColumn(matrix, 1).normalize(),
    z = new Vector3().setFromMatrixColumn(matrix, 2).normalize();
  return (
    Math.max(Math.abs(x.dot(y)), Math.abs(x.dot(z)), Math.abs(y.dot(z))) > 1e-6
  );
}
