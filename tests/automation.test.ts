import { expect, it } from "vitest";
import {
  Group,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  Object3D,
} from "three";
import { newProject } from "../packages/document";
import { importNodes, disposeSource } from "../packages/scene-core";
import { applyEditorTransaction } from "../packages/scene-core/automation";
it("typed transactions convert world units, compose moves and do not mutate on partial failure", () => {
  const root = new Group(),
    piece = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
  root.name = "Grupo";
  root.scale.set(2, 1, 1);
  piece.name = "Pieza";
  root.add(piece);
  root.updateMatrixWorld(true);
  const doc = newProject();
  doc.nodes = importNodes(root, "a".repeat(64));
  doc.resources["a".repeat(64)] = { name: "fixture", bytes: 1 };
  const id = doc.nodes[1].id;
  piece.userData.atelierId = id;
  root.userData.atelierId = doc.nodes[0].id;
  const map = new Map<string, Object3D>([
      [id, piece],
      [doc.nodes[0].id, root],
    ]),
    before = JSON.stringify(doc);
  const result = applyEditorTransaction(
    doc,
    {
      version: 1,
      operations: [
        { type: "rename", id, name: "Silla" },
        { type: "move", id, delta: [50, 0, 0], unit: "cm", space: "world" },
        { type: "move", id, delta: [500, 0, 0], unit: "mm", space: "world" },
      ],
    },
    map,
  );
  expect(result.document.nodes[1].matrix[12]).toBeCloseTo(0.5);
  expect(result.document.nodes[1].name).toBe("Silla");
  expect(JSON.stringify(doc)).toBe(before);
  expect(() =>
    applyEditorTransaction(
      doc,
      {
        version: 1,
        operations: [
          { type: "rename", id, name: "Cambiar" },
          {
            type: "move",
            id: "missing",
            delta: [1, 0, 0],
            unit: "m",
            space: "world",
          },
        ],
      },
      map,
    ),
  ).toThrow(/No existe/);
  expect(JSON.stringify(doc)).toBe(before);
  expect(() =>
    applyEditorTransaction(
      doc,
      {
        version: 1,
        operations: [{ type: "rename", id, name: "Nuevo", script: "anything" }],
      },
      map,
    ),
  ).toThrow();
  expect(JSON.stringify(doc)).toBe(before);
  disposeSource(root);
});
