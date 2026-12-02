import { setPhotoSampling } from "../../../../packages/document";
import {
  applySolarStudy,
  solarPosition,
} from "../../../../packages/document/solar-study";
import {
  applyMeasurementEdit,
  resolveMeasurements,
} from "../../../../packages/document/dimensions";
import { writeNotebookEntry } from "../../../../packages/document/notebook";
import { Mesh } from "three";
import { t } from "../../../../packages/i18n";
import {
  defaultLighting,
  defaultRoom,
  descendants,
  validateProject,
  type Project,
  type SceneNode,
} from "../../../../packages/document";
import { cameraSchema } from "../../../../packages/document/camera";
import { cloneData } from "../../../../packages/document/clone";
import {
  environments,
  lightSchema,
} from "../../../../packages/document/environment";
import {
  containingRoom,
  roomRoots,
} from "../../../../packages/document/organization";
import { roomTiles } from "../../../../packages/document/spatial";
import { applyWallOpening } from "../../../../packages/scene-core/wall-openings";
import { captureScenario } from "../../../../packages/document/scenarios";
import {
  duplicateNodes,
  removeNodes,
  transformLocked,
} from "../../../../packages/document/selection";
import {
  AssetCache,
  buildScene,
  nodeAt,
  sha256,
} from "../../../../packages/scene-core";
import { validateRoomPosition } from "../../../../packages/scene-core/apartment";
import {
  applyNodeMaterial,
  localPoseMatrix,
} from "../../../../packages/scene-core/automation";
import { validatePlacement } from "../../../../packages/scene-core/constraints";
import { readAsset, storeAsset } from "../backend";
import { catalog, catalogNodes, type SceneAssetStorage } from "../catalog";
import { makeTemplate, roomNodes, roomTemplates } from "../templates";
import { editSceneSchema, readSchemas } from "./scene-tool-schema";
export { sceneToolDefinitions } from "./scene-tool-schema";

function findNode(doc: Project, id: string) {
  const node = doc.nodes.find((item) => item.id === id);
  if (!node) throw Error(t("No existe el nodo «{0}».", [id]));
  return node;
}

function nodeInfo(node: SceneNode) {
  return {
    id: node.id,
    name: node.name,
    parentId: node.parentId,
    locked: node.locked,
    catalogId: node.catalogId,
    kind: node.roomConfig
      ? "room"
      : (node.surfaceRole ?? (node.catalogId ? "catalog" : "node")),
  };
}

function page<T>(items: T[], offset = 0, limit = 25) {
  return {
    total: items.length,
    offset,
    nextOffset: offset + limit < items.length ? offset + limit : null,
    items: items.slice(offset, offset + limit),
  };
}

export async function readSceneTool(
  doc: Project,
  name: string,
  input: unknown,
): Promise<unknown> {
  switch (name) {
    case "get_scene": {
      readSchemas.get_scene.parse(input);
      return cloneData({
        id: doc.id,
        name: doc.name,
        revision: doc.modified,
        nodeCount: doc.nodes.length,
        photoSampling: doc.photoSampling ?? "off",
        rooms: page(roomRoots(doc.nodes).map(nodeInfo)),
        lighting: {
          ...(doc.lighting ?? defaultLighting),
          solarStudy: undefined,
        },
        solarPosition: doc.lighting?.solarStudy
          ? solarPosition(doc.lighting.solarStudy)
          : undefined,
        lights: doc.lights ?? [],
        camera: doc.camera,
        views: (doc.views ?? []).map(({ id, name, roomId }) => ({
          id,
          name,
          roomId,
        })),
        proposals: doc.snapshots.map(({ id, label }) => ({ id, label })),
      });
    }
    case "list_measurements": {
      const { offset, limit } = readSchemas.list_measurements.parse(input);
      return page(resolveMeasurements(doc), offset, limit);
    }
    case "list_nodes": {
      const { parent, query, offset, limit } =
        readSchemas.list_nodes.parse(input);
      const search = query?.trim().toLowerCase() ?? "";
      return page(
        doc.nodes
          .filter(
            (n) =>
              (parent === undefined || n.parentId === parent) &&
              (!search ||
                n.name.toLowerCase().includes(search) ||
                n.id === search),
          )
          .map(nodeInfo),
        offset,
        limit,
      );
    }
    case "get_node": {
      const node = findNode(doc, readSchemas.get_node.parse(input).id);
      const cache = new AssetCache(readAsset);
      try {
        const source = nodeAt((await cache.get(node.asset)).root, node.path);
        const materials =
          source instanceof Mesh
            ? Array.isArray(source.material)
              ? source.material
              : [source.material]
            : [];
        return cloneData({
          ...nodeInfo(node),
          roomId: containingRoom(doc.nodes, node.id)?.id,
          roomConfig: node.roomConfig,
          walls: node.roomConfig
            ? roomTiles(node.roomConfig).edges.map(({ id, side, length }) => ({
                id,
                side,
                length,
              }))
            : undefined,
          matrix: node.matrix,
          visible: node.visible,
          published: node.published,
          children: page(
            doc.nodes.filter((n) => n.parentId === node.id).map(nodeInfo),
          ),
          materials: materials.map((m, slot) => {
            const { supply: _supply, ...edit } = node.materials[slot] ?? {};
            return {
              slot,
              name: m.name,
              sourceColor: m.color?.getHexString(),
              roughness: m.roughness,
              metalness: m.metalness,
              edit,
            };
          }),
        });
      } finally {
        await cache.dispose();
      }
    }
    case "search_catalog": {
      const { query, category, offset, limit } =
        readSchemas.search_catalog.parse(input);
      const search = query?.trim().toLowerCase() ?? "";
      return page(
        (await catalog())
          .filter(
            (item) =>
              (!category ||
                item.category.toLowerCase() === category.toLowerCase()) &&
              [item.id, item.name, item.style, item.category].some((v) =>
                v.toLowerCase().includes(search),
              ),
          )
          .map(({ id, name, category, style, mount, dimensions }) => ({
            id,
            name,
            category,
            style,
            mount,
            dimensions,
          })),
        offset,
        limit,
      );
    }
    case "list_templates":
      readSchemas.list_templates.parse(input);
      return roomTemplates
        .filter((t) => !t.apartment)
        .map(({ id, name, size, items }) => ({
          id,
          name,
          size,
          itemCount: items.length,
        }));
    default:
      throw Error(t("Herramienta de consulta desconocida «{0}».", [name]));
  }
}

export interface PreparedSceneEdits {
  project: Project;
  summary: string;
  baseRevision: string;
  persistAssets(): Promise<void>;
}

/** Builds an independent draft. Generated GLBs reach the project store only after approval. */
export async function prepareSceneEdits(
  doc: Project,
  input: unknown,
): Promise<PreparedSceneEdits> {
  const { revision, operations } = editSceneSchema.parse(input);
  if (revision !== doc.modified)
    throw Error(
      t("La revisión del proyecto ha cambiado. Consulta la escena de nuevo."),
    );
  const draft = cloneData(doc);
  const blobs = new Map<string, ArrayBuffer>();
  const storage: SceneAssetStorage = {
    async readAsset(hash) {
      return blobs.get(hash) ?? readAsset(hash);
    },
    async storeAsset(bytes) {
      const hash = await sha256(bytes);
      blobs.set(hash, bytes);
      return hash;
    },
  };
  const cache = new AssetCache(storage.readAsset);
  const aliases = new Map<string, string>();
  const placed = new Set<string>();
  const changedRooms = new Set<string>();
  const changes: string[] = [];
  function resolve(ref: string) {
    if (!ref.startsWith("@")) return ref;
    const [alias, role, ...rest] = ref.slice(1).split(".");
    const id = aliases.get(alias);
    if (id && !role && !rest.length) return id;
    const face =
      id &&
      role &&
      !rest.length &&
      draft.nodes.find((n) => n.parentId === id && n.surfaceRole === role);
    if (face) return face.id;
    throw Error(t("Referencia de lote desconocida «{0}».", [ref]));
  }
  function writable(id: string) {
    if (transformLocked(draft.nodes, id))
      throw Error(t("«{0}» está bloqueado.", [findNode(draft, id).name]));
  }
  async function materialNode(ref: string) {
    const match = /^(@[A-Za-z][A-Za-z0-9_-]*)\.mesh(\d{1,4})$/.exec(ref);
    if (!match) return findNode(draft, resolve(ref));
    const root = findNode(draft, resolve(match[1]));
    const subtree = descendants(draft.nodes, root.id);
    const source = (await cache.get(root.asset)).root;
    const meshes = draft.nodes.filter(
      (n) =>
        subtree.has(n.id) &&
        n.asset === root.asset &&
        nodeAt(source, n.path) instanceof Mesh,
    );
    const node = meshes[Number(match[2])];
    if (!node) throw Error(t("No existe el nodo «{0}».", [ref]));
    return node;
  }
  function room(ref: string) {
    const id = resolve(ref);
    const node = roomRoots(draft.nodes).find((n) => n.id === id);
    if (!node) throw Error(t("«{0}» no identifica una estancia.", [ref]));
    writable(id);
    return node;
  }
  function append(part: Pick<Project, "nodes" | "resources">) {
    draft.nodes.push(...part.nodes);
    Object.assign(draft.resources, part.resources);
  }
  function reposition(node: SceneNode) {
    (node.roomConfig ? changedRooms : placed).add(node.id);
  }
  async function checkPlacement(project: Project) {
    for (const node of project.nodes)
      if (changedRooms.has(node.id)) validateRoomPosition(project, node);
    const matrices = Object.fromEntries(
      project.nodes
        .filter((n) => placed.has(n.id))
        .map((n) => [n.id, n.matrix]),
    );
    if (Object.keys(matrices).length) {
      const built = await buildScene(project, cache, false);
      try {
        validatePlacement(project, built.map, matrices, true);
      } finally {
        built.dispose();
      }
    }
    changedRooms.clear();
    placed.clear();
  }
  try {
    for (const [index, op] of operations.entries()) {
      try {
        if ("alias" in op && op.alias && aliases.has(op.alias))
          throw Error(t("Alias repetido «{0}».", [op.alias]));
        let created: string | undefined;
        switch (op.type) {
          case "create_room":
          case "add_template": {
            let part: Pick<Project, "nodes" | "resources">;
            if (op.type === "create_room") {
              part = await roomNodes(
                {
                  ...defaultRoom,
                  width: op.width,
                  depth: op.depth,
                  height: op.height ?? defaultRoom.height,
                  ceiling: op.ceiling ?? defaultRoom.ceiling,
                },
                storage.storeAsset,
              );
            } else {
              const template = roomTemplates.find(
                (t) => !t.apartment && t.id === op.templateId,
              );
              if (!template)
                throw Error(t("Plantilla desconocida «{0}».", [op.templateId]));
              part = await makeTemplate(template, undefined, storage);
            }
            const root = part.nodes.find((n) => n.roomConfig)!;
            root.name = op.name ?? root.name;
            root.matrix = localPoseMatrix(root.matrix, op);
            append(part);
            changedRooms.add(root.id);
            created = root.id;
            changes.push(
              t("Crear estancia «{0}» ({1} × {2} m)", [
                root.name,
                root.roomConfig!.width,
                root.roomConfig!.depth,
              ]),
            );
            break;
          }
          case "edit_wall_opening": {
            const parent = room(op.room);
            const edit =
              op.edit.action === "insert"
                ? op.edit
                : { ...op.edit, id: resolve(op.edit.id) };
            created = applyWallOpening(draft, parent.id, edit);
            const title =
              edit.action === "remove"
                ? t("Eliminar hueco de «{0}»", [parent.name])
                : edit.action === "update"
                  ? t("Modificar hueco de «{0}»", [parent.name])
                  : t("Crear hueco en «{0}»", [parent.name]);
            changes.push(title);
            break;
          }
          case "add_catalog": {
            const parent = room(op.room);
            const item = (await catalog()).find((v) => v.id === op.catalogId);
            if (!item)
              throw Error(t("Modelo desconocido «{0}».", [op.catalogId]));
            const part = await catalogNodes(item, storage);
            const root = part.nodes[0];
            root.parentId = parent.id;
            root.name = op.name ?? root.name;
            root.matrix = localPoseMatrix(root.matrix, op);
            append(part);
            placed.add(root.id);
            created = root.id;
            changes.push(t("Colocar «{0}» en «{1}»", [root.name, parent.name]));
            break;
          }
          case "delete":
          case "duplicate":
          case "rename":
          case "transform":
          case "set_material": {
            const node =
              op.type === "set_material"
                ? await materialNode(op.id)
                : findNode(draft, resolve(op.id));
            const architecturalFace =
              node.surfaceRole &&
              node.parentId &&
              findNode(draft, node.parentId).roomConfig;
            writable(
              op.type === "set_material" && architecturalFace
                ? node.parentId!
                : node.id,
            );
            if (op.type === "set_material") {
              if (!Object.keys(op.value).length)
                throw Error(t("Indica las propiedades del acabado."));
              applyNodeMaterial(
                node,
                nodeAt((await cache.get(node.asset)).root, node.path),
                op.slot,
                op.value,
              );
              changes.push(
                t("Cambiar material {0} de «{1}»", [op.slot, node.name]),
              );
            } else if (op.type === "rename") {
              changes.push(t("Renombrar «{0}» a «{1}»", [node.name, op.name]));
              node.name = op.name;
            } else if (op.type === "delete") {
              const subtree = descendants(draft.nodes, node.id);
              if (
                draft.nodes.some(
                  (n) => subtree.has(n.id) && n.locked && !n.surfaceRole,
                )
              )
                throw Error(t("El conjunto contiene nodos bloqueados."));
              removeNodes(draft, [node.id]);
              changes.push(
                t("Eliminar «{0}» y sus {1} descendientes", [
                  node.name,
                  subtree.size - 1,
                ]),
              );
            } else {
              if (
                op.position === undefined &&
                op.yaw === undefined &&
                op.scale === undefined
              )
                throw Error(t("Indica posición, orientación o escala."));
              const matrix = localPoseMatrix(node.matrix, op);
              if (op.type === "duplicate") {
                [created] = duplicateNodes(draft, [node.id], {
                  [node.id]: matrix,
                });
                const copy = findNode(draft, created);
                copy.name = op.name ?? copy.name;
                reposition(copy);
                changes.push(
                  t("Duplicar «{0}» como «{1}»", [node.name, copy.name]),
                );
              } else {
                if (node.roomConfig?.openings?.some((o) => o.link))
                  throw Error(
                    t(
                      "La estancia está conectada a otra mediante una abertura.",
                    ),
                  );
                node.matrix = matrix;
                reposition(node);
                changes.push(t("Transformar «{0}»", [node.name]));
              }
            }
            break;
          }
          case "add_light": {
            const roomId = op.room ? room(op.room).id : null;
            const [x, y, z] = op.position;
            const spec = lightSchema.parse({
              name: op.name,
              id: crypto.randomUUID(),
              kind: op.kind,
              roomId,
              position: op.position,
              target: op.target ?? [x, Math.max(-1000, y - 1), z],
              kelvin: 3000,
              lumens: 800,
              range: 8,
              angle: 45,
              enabled: true,
              shadow: true,
              ...op.settings,
            });
            (draft.lights ??= []).push(spec);
            created = spec.id;
            changes.push(
              t("Añadir luz «{0}» ({1} lm)", [spec.name, spec.lumens]),
            );
            break;
          }
          case "set_light": {
            const id = resolve(op.id);
            const spec = draft.lights?.find((l) => l.id === id);
            if (!spec) throw Error(t("No existe la luz «{0}».", [op.id]));
            if (spec.roomId) writable(spec.roomId);
            Object.assign(spec, lightSchema.parse({ ...spec, ...op.value }));
            changes.push(t("Ajustar luz «{0}»", [spec.name]));
            break;
          }
          case "set_environment":
            draft.lighting = {
              ...defaultLighting,
              ...draft.lighting,
              solarStudy: undefined,
              environment: { ...environments[op.preset], ...op.settings },
              exposure:
                op.exposure ??
                draft.lighting?.exposure ??
                defaultLighting.exposure,
            };
            changes.push(t("Ajustar ambiente «{0}»", [op.preset]));
            break;
          case "set_camera":
            if (op.position.every((v, i) => v === op.target[i]))
              throw Error(t("La cámara y su objetivo coinciden."));
            draft.camera = cameraSchema.parse(op);
            changes.push(
              t("Situar cámara a {0} m, campo {1}°", [
                op.position.join(", "),
                op.fov,
              ]),
            );
            break;
          case "save_view":
            (draft.views ??= []).push({
              id: crypto.randomUUID(),
              name: op.name,
              roomId: op.room ? room(op.room).id : undefined,
              camera: cloneData(draft.camera),
              mode: op.mode ?? "scene",
              published: op.published ?? false,
            });
            changes.push(t("Guardar vista «{0}»", [op.name]));
            break;
          case "edit_measurement": {
            const edit = op.edit;
            if (edit.action !== "remove") {
              for (const point of [edit.a, edit.b])
                if (point?.nodeId) point.nodeId = resolve(point.nodeId);
            }
            created = applyMeasurementEdit(draft, edit);
            changes.push(t("Actualizar cota del proyecto"));
            break;
          }
          case "set_photo_sampling":
            setPhotoSampling(draft, op.method);
            changes.push(
              t("Muestreo de luz") +
                " · " +
                (op.method === "radiance-cache"
                  ? t("Cascadas de radiancia · experimental")
                  : t("Estándar")),
            );
            break;
          case "set_solar_study": {
            draft.lighting = applySolarStudy(draft.lighting, op.study);
            const sun = solarPosition(op.study);
            changes.push(
              t("Acimut {0}° · altura {1}°", [
                sun.azimuth.toFixed(1),
                sun.elevation.toFixed(1),
              ]),
            );
            break;
          }
          case "write_document": {
            const { type: _type, id, ...fields } = op;
            created = writeNotebookEntry(draft, fields, id);
            changes.push(t("Guardar en el cuaderno: {0}", [fields.title]));
            break;
          }
          case "capture_proposal":
            await checkPlacement(draft);
            draft.snapshots.push(captureScenario(draft, op.name));
            changes.push(t("Capturar propuesta «{0}»", [op.name]));
            break;
        }
        if ("alias" in op && op.alias && created)
          aliases.set(op.alias, created);
      } catch (error) {
        throw Error(
          t("Operación {0} ({1}): {2}", [
            index + 1,
            op.type,
            error instanceof Error ? error.message : String(error),
          ]),
        );
      }
    }
    const project = validateProject(draft);
    await checkPlacement(project);
    return {
      project,
      summary: changes.join("\n"),
      baseRevision: revision,
      async persistAssets() {
        for (const [hash, bytes] of blobs)
          if ((await storeAsset(bytes)) !== hash)
            throw Error(t("El recurso guardado no coincide con su contenido."));
      },
    };
  } finally {
    await cache.dispose();
  }
}
