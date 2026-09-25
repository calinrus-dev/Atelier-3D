import { Matrix4, Vector3 } from "three";
import { defaultRoom, newProject } from "../packages/document";
import { environments } from "../packages/document/environment";
import { adjacentMatrix, connectRooms } from "../packages/scene-core/apartment";
import { configureRoom } from "../packages/scene-core/architecture";
import {
  makeTemplate,
  roomNodes,
  roomTemplates,
} from "../apps/desktop/src/templates";
import { makeShot } from "../packages/document/film";
import { AssetCache, buildScene } from "../packages/scene-core";
import { readAsset } from "../apps/desktop/src/backend";
import { fitCamera } from "../packages/viewer-runtime/render";
export async function apartmentFixture() {
  const doc = newProject("Piso · Ejemplo 0.5");
  const add = async (id: string) => {
    const part = await makeTemplate(roomTemplates.find((t) => t.id === id)!);
    doc.nodes.push(...part.nodes);
    Object.assign(doc.resources, part.resources);
    return part.nodes.find((n) => n.roomConfig)!;
  };
  const living = await add("living"),
    kitchen = await add("kitchen");
  kitchen.matrix = adjacentMatrix(living, kitchen.roomConfig!, "east");
  kitchen.matrix[14] =
    (living.roomConfig!.depth - kitchen.roomConfig!.depth) / 2;
  const corridorPart = await roomNodes({
    ...defaultRoom,
    width: 10.15,
    depth: 1.5,
  });
  doc.nodes.push(...corridorPart.nodes);
  Object.assign(doc.resources, corridorPart.resources);
  const corridor = doc.nodes.find((n) => n.id === corridorPart.rootId)!;
  corridor.name = "Pasillo";
  corridor.matrix = adjacentMatrix(living, corridor.roomConfig!, "south");
  corridor.matrix[12] = 2.275;
  const bedroom = await add("bedroom"),
    bathroom = await add("bathroom");
  bedroom.matrix = adjacentMatrix(corridor, bedroom.roomConfig!, "south");
  bedroom.matrix[12] = -0.6;
  bathroom.matrix = adjacentMatrix(corridor, bathroom.roomConfig!, "south");
  bathroom.matrix[12] = 4.8;
  connectRooms(doc, living.id, kitchen.id, 1.1);
  connectRooms(doc, living.id, corridor.id, 1.1);
  connectRooms(doc, kitchen.id, corridor.id, 1.1);
  connectRooms(doc, bedroom.id, corridor.id, 1.1);
  connectRooms(doc, bathroom.id, corridor.id, 1);
  for (const r of [living, kitchen, bedroom]) {
    const c = r.roomConfig!;
    const openings = [
      ...(c.openings ?? []),
      {
        id: crypto.randomUUID(),
        wall: r === bedroom ? "south" : "north",
        kind: "window" as const,
        offset: (c.width - 1.6) / 2,
        width: 1.6,
        height: 1.2,
        sill: 1,
        frame: true,
        glass: true,
      },
    ];
    configureRoom(doc.nodes, r.id, { ...c, openings });
  }
  for (const r of [living, kitchen, corridor, bedroom, bathroom])
    configureRoom(doc.nodes, r.id, { ...r.roomConfig!, ceiling: true });
  // Move the bedroom headboard away from the north doorway in this layout.
  for (const n of doc.nodes.filter(
    (n) =>
      (n.parentId === bedroom.id || n.parentId === bathroom.id) &&
      !n.surfaceRole,
  )) {
    n.matrix = new Matrix4()
      .makeRotationY(Math.PI)
      .multiply(new Matrix4().fromArray(n.matrix))
      .toArray();
  }
  doc.lighting = {
    background: "auto",
    exposure: 0.9,
    cutaway: true,
    environment: environments.day,
  };
  doc.lights = [living, kitchen, corridor, bedroom, bathroom].map((r, i) => ({
    id: crypto.randomUUID(),
    name: `Luz · ${r.name}`,
    roomId: r.id,
    kind: r === kitchen ? "spot" : "point",
    position: [0, r.roomConfig!.height - 0.3, 0],
    target: [0, 0, 0],
    kelvin: 3000,
    lumens: r === corridor ? 600 : 1200,
    range: 14,
    angle: 45,
    enabled: true,
    shadow: i < 2,
  }));
  const raw = [
    [1.5, 1.65, 1.4],
    [0, 1.65, 1.4],
    [0, 1.65, 3.1],
    [2.275, 1.65, 3.1],
    [4.8, 1.65, 3.1],
    [4.8, 1.65, 4.8],
  ];
  const points = raw.map((position, i) => ({
    position: position as [number, number, number],
    target: new Vector3(
      ...(raw[Math.min(i + 1, raw.length - 1)] as [number, number, number]),
    )
      .add(i === raw.length - 1 ? new Vector3(0, 0, 1) : new Vector3())
      .toArray(),
    fov: 65,
  }));
  doc.film = {
    shots: [
      {
        ...makeShot(null, "path", "Salón · Pasillo · Baño"),
        path: points,
        duration: 6,
        height: 1.65,
      },
    ],
  };
  const cache = new AssetCache(readAsset),
    built = await buildScene(doc, cache);
  doc.camera = fitCamera(built.group, 1.6);
  built.dispose();
  await cache.dispose();
  return doc;
}
