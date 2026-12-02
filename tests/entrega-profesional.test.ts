import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PDFArray, PDFDocument, PDFRawStream } from "pdf-lib";
import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  Texture,
  Vector3,
} from "three";
import { expect, it } from "vitest";
import {
  defaultRoom,
  newProject,
  validateProject,
  type Project,
} from "../packages/document";
import { defaultBudget } from "../packages/document/commercial";
import { makeShot } from "../packages/document/film";
import {
  captureScenario,
  restoreScenario,
  scenarioDocument,
} from "../packages/document/scenarios";
import { budgetLines } from "../packages/export-core/budget";
import { quantitiesCSV } from "../packages/export-core/quantities";
import { technicalPDF } from "../packages/export-core/technical-pdf";
import { disposeSource, importNodes } from "../packages/scene-core";
import {
  architecturalSource,
  initializeRoom,
  wallMatrix,
} from "../packages/scene-core/architecture";
import { applyTextureMaps } from "../packages/scene-core/material-textures";

it("aplicar una propuesta conserva el montaje actual y su pista de audio", () => {
  const doc = newProject("Propuesta A");
  const snapshot = captureScenario(doc, "Misma escena");
  doc.snapshots.push(snapshot);
  const asset = "b".repeat(64);
  doc.resources[asset] = { name: "banda sonora", bytes: 42 };
  doc.film = {
    shots: [makeShot(null, "static"), makeShot(null, "orbit-half")],
    audio: {
      asset,
      volume: 0.8,
      offset: 1,
      start: 0,
      distance: 5,
      loop: false,
      enabled: true,
    },
  };
  const restored = restoreScenario(validateProject(doc), snapshot);
  expect(restored.film).toEqual(doc.film);
  expect(restored.resources[asset]).toEqual(doc.resources[asset]);
});

function addRoom(doc: Project, elevation: number) {
  const asset = "a".repeat(64);
  const source = architecturalSource();
  const nodes = importNodes(source, asset);
  disposeSource(source);
  const room = initializeRoom(nodes, { ...defaultRoom, width: 5, depth: 4 });
  room.matrix[13] = elevation;
  doc.nodes.push(...nodes);
  doc.resources[asset] = { name: "estancia.glb", bytes: 42 };
  return room;
}

it("una propuesta sin el objetivo de una toma se puede previsualizar y se rechaza al aplicar", () => {
  const project = newProject();
  const snapshot = captureScenario(project, "Antes de añadir el salón");
  project.snapshots.push(snapshot);
  const room = addRoom(project, 0);
  project.film = { shots: [makeShot(room.id)] };
  const doc = validateProject(project);
  const before = structuredClone(doc);
  expect(scenarioDocument(doc, snapshot).nodes).toHaveLength(0);
  expect(() => restoreScenario(doc, snapshot)).toThrow();
  expect(doc).toEqual(before);
});

async function sheetDrawings(doc: Project, font: ArrayBuffer) {
  const bytes = await technicalPDF(doc, { scale: 50, paper: "A4" }, font);
  const pdf = await PDFDocument.load(bytes);
  // La vivienda cabe en una hoja por planta. La última hoja recoge las mediciones.
  expect(pdf.getPageCount()).toBe(3);
  return pdf
    .getPages()
    .slice(0, 2)
    .map((page) => {
      const contents = page.node.Contents();
      if (!(contents instanceof PDFArray))
        throw Error("Falta el dibujo de la planta");
      const hash = createHash("sha256");
      for (const ref of contents.asArray()) {
        const stream = pdf.context.lookup(ref);
        if (!(stream instanceof PDFRawStream))
          throw Error("El dibujo no contiene instrucciones PDF");
        hash.update(stream.getContents());
      }
      return hash.digest("hex");
    });
}

it("mover y girar un tabique solo cambia su planta en el PDF y conserva su importe", async () => {
  const doc = newProject("Salón");
  addRoom(doc, 0);
  const room = addRoom(doc, 3.2);
  room.name = "Planta superior";
  doc.budget = { ...defaultBudget, wallRate: 10 };
  const previous = budgetLines(doc).subtotal;
  const template = doc.nodes.find(
    (n) => n.parentId === room.id && n.surfaceRole === "north",
  )!;
  const wall = structuredClone(template);
  wall.id = crypto.randomUUID();
  wall.name = "Tabique interior";
  wall.parentId = room.id;
  wall.surfaceRole = "wall";
  wall.locked = false;
  wall.wallConfig = { length: 3, thickness: 0.1, height: 2.5 };
  wall.matrix = wallMatrix(
    new Vector3(-1.5, 0, 0),
    new Vector3(1.5, 0, 0),
    2.5,
    0.1,
  ).toArray();
  doc.nodes.push(wall);
  const before = validateProject(doc);
  wall.matrix[14] += 0.4;
  const moved = validateProject(doc);
  wall.matrix = wallMatrix(
    new Vector3(0, 0, -1.1),
    new Vector3(0, 0, 1.9),
    2.5,
    0.1,
  ).toArray();
  const rotated = validateProject(doc);
  expect(budgetLines(before).subtotal - previous).toBeCloseTo(75);
  expect(budgetLines(moved).subtotal).toBe(budgetLines(before).subtotal);
  expect(budgetLines(rotated).subtotal).toBe(budgetLines(before).subtotal);
  const csv = new TextDecoder().decode(quantitiesCSV(rotated));
  expect(csv).toContain('"Planta superior","Tabique interior","7.5","m²"');
  wall.visible = false;
  const hidden = validateProject(doc);
  expect(budgetLines(hidden).subtotal).toBe(previous);
  expect(new TextDecoder().decode(quantitiesCSV(hidden))).not.toContain(
    '"Tabique interior"',
  );
  const font = Uint8Array.from(
    await readFile("public/fonts/NotoSans.ttf"),
  ).buffer;
  const [lower, upper] = await sheetDrawings(before, font);
  const [lowerMoved, upperMoved] = await sheetDrawings(moved, font);
  const [lowerRotated, upperRotated] = await sheetDrawings(rotated, font);
  expect(lowerMoved).toBe(lower);
  expect(lowerRotated).toBe(lower);
  expect(upperMoved).not.toBe(upper);
  expect(upperRotated).not.toBe(upperMoved);
});

it("girar un acabado importado conserva sus repeticiones en los dos ejes", async () => {
  const texture = new Texture();
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(4, 2);
  const mesh = new Mesh(
    new BoxGeometry(),
    new MeshStandardMaterial({ map: texture }),
  );
  const owned: Texture[] = [];
  try {
    await applyTextureMaps(
      mesh,
      0,
      { rotation: 90 },
      async () => {
        throw Error("Girar el mapa existente no requiere cargar otro recurso");
      },
      owned,
    );
    expect(mesh.material.map?.rotation).toBeCloseTo(Math.PI / 2);
    expect(mesh.material.map?.repeat.toArray()).toEqual([4, 2]);
  } finally {
    owned.forEach((map) => map.dispose());
    texture.dispose();
    mesh.material.dispose();
    mesh.geometry.dispose();
  }
});
