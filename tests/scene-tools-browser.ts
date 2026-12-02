import { newProject, validateProject } from "../packages/document";
import { readAsset } from "../apps/desktop/src/backend";
import {
  prepareSceneEdits,
  readSceneTool,
} from "../apps/desktop/src/agent/scene-tools";

async function failure(action: Promise<unknown>) {
  try {
    await action;
  } catch (error) {
    return String(error);
  }
  throw Error("Se esperaba un rechazo de la operación.");
}

export async function inspectSceneTools() {
  const source = newProject("Estudio de prueba"),
    revision = source.modified;
  const before = JSON.stringify(source);
  const edits = [
    {
      type: "create_room",
      alias: "salon",
      name: "Salón editable",
      width: 6,
      depth: 5,
      height: 2.7,
      position: [2, 0, 1],
    },
    {
      type: "add_catalog",
      alias: "mesa",
      catalogId: "kenney-tableCoffee",
      room: "@salon",
      name: "Mesa",
      position: [-1, 0, 0],
      yaw: 30,
    },
    {
      type: "duplicate",
      alias: "mesa2",
      id: "@mesa",
      name: "Segunda",
      position: [1, 0, 0],
      yaw: -30,
    },
    { type: "rename", id: "@mesa2", name: "Mesa auxiliar" },
    { type: "transform", id: "@mesa2", position: [1.5, 0, 0], yaw: 45 },
    {
      type: "set_material",
      id: "@mesa2.mesh0",
      slot: 0,
      value: { color: "#253617", sheenRoughness: 0.3 },
    },
    {
      type: "set_material",
      id: "@salon.floor",
      slot: 0,
      value: { surface: "tiles", tileSize: 0.6, groutMillimetres: 3 },
    },
    {
      type: "add_light",
      alias: "luz",
      name: "Lectura",
      kind: "area",
      room: "@salon",
      position: [0, 2.4, 0],
    },
    { type: "set_light", id: "@luz", value: { kelvin: 3200, lumens: 1200 } },
    { type: "set_environment", preset: "evening", exposure: 1.1 },
    { type: "set_camera", position: [3, 2, 3], target: [0, 1, 0], fov: 45 },
    { type: "save_view", name: "Entrada", room: "@salon" },
    { type: "capture_proposal", name: "Opción cálida" },
  ];
  const prepared = await prepareSceneEdits(source, {
    revision,
    operations: edits,
  });
  const hashes = Object.keys(prepared.project.resources);
  for (const hash of hashes) await failure(readAsset(hash));
  await prepared.persistAssets();
  const saved = validateProject(JSON.parse(JSON.stringify(prepared.project)));
  const room = saved.nodes.find((n) => n.roomConfig)!;
  const floor = saved.nodes.find((n) => n.surfaceRole === "floor")!;
  const tables = saved.nodes.filter((n) => n.catalogId);
  const info = await readSceneTool(saved, "get_node", { id: floor.id });
  const children = await readSceneTool(saved, "list_nodes", {
    parent: room.id,
    limit: 1,
  });
  const catalog = await readSceneTool(saved, "search_catalog", {
    query: "kenney-tableCoffee",
    limit: 1,
  });
  const res = (operations: unknown[]) =>
    prepareSceneEdits(saved, { revision: saved.modified, operations });
  const rollback = JSON.stringify(saved);
  const collision = await failure(
    res([{ type: "transform", id: tables[0].id, position: [1.5, 0, 0] }]),
  );
  const outside = await failure(
    res([{ type: "transform", id: tables[0].id, position: [20, 0, 0] }]),
  );
  const locked = await failure(
    res([
      { type: "rename", id: room.id, name: "Temporal" },
      { type: "delete", id: floor.id },
    ]),
  );
  const stale = await failure(
    prepareSceneEdits(saved, { revision: "anterior", operations: [edits[10]] }),
  );
  const alias = await failure(res([edits[7], edits[8]]));
  const template = await res([
    {
      type: "add_template",
      templateId: "office",
      name: "Despacho",
      position: [12, 0, 0],
    },
  ]);
  const deleted = await res([{ type: "delete", id: tables[0].id }]);
  return {
    unmodified:
      before === JSON.stringify(source) && rollback === JSON.stringify(saved),
    changes: prepared.summary.split("\n").length,
    countAfterDelete: deleted.project.nodes.filter((n) => n.catalogId).length,
    info,
    children,
    catalog,
    views: saved.views?.map((v) => ({
      name: v.name,
      belongs: v.roomId === room.id,
      fov: v.camera.fov,
    })),
    lighting: saved.lights?.[0],
    environment: saved.lighting?.environment?.preset,
    proposal: saved.snapshots[0].label,
    templateFurnished: template.project.nodes.some(
      (n) =>
        n.catalogId &&
        n.parentId ===
          template.project.nodes.find(
            (r) => r.name === "Despacho" && r.roomConfig,
          )?.id,
    ),
    tintedMeshCount: saved.nodes.filter(
      (n) => n.materials[0]?.color === "#253617",
    ).length,
    second: tables[1].matrix.slice(12, 15),
    tables: tables.map((n) => n.name),
    hashCount: hashes.length,
    collision,
    outside,
    locked,
    stale,
    alias,
  };
}
