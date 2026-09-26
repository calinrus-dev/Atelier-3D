import { expect, it } from "vitest";
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
} from "three";
import { importNodes, disposeSource } from "../packages/scene-core";
import { createPlacementValidator } from "../packages/scene-core/constraints";
import { newProject } from "../packages/document";

it("keeps imported-room furniture inside its floor and rejects walls, enclosed objects and invalid group moves", () => {
  const scene = new Group();
  scene.name = "Sala";
  scene.userData.collisionMode = "surface";
  scene.userData.walkable = true;
  const shell = new Mesh(new BoxGeometry(6, 3, 6), new MeshStandardMaterial());
  shell.name = "Arquitectura";
  shell.position.y = 1.5;
  const sofa = new Mesh(new BoxGeometry(2, 1, 1), new MeshStandardMaterial());
  sofa.name = "Sofá";
  sofa.position.set(-1, 0.5, 0);
  sofa.userData.collisionMode = "solid";
  sofa.userData.walkable = false;
  const other = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
  other.name = "Mesa";
  other.position.set(1, 0.5, 0);
  other.userData.collisionMode = "solid";
  other.userData.walkable = false;
  scene.add(shell, sofa, other);
  scene.updateMatrixWorld(true);
  const doc = newProject(),
    hash = "a".repeat(64);
  doc.nodes = importNodes(scene, hash);
  doc.resources[hash] = { name: "room.glb", bytes: 1 };
  const root = doc.nodes.find((n) => n.name === "Sala")!,
    a = doc.nodes.find((n) => n.name === "Sofá")!,
    b = doc.nodes.find((n) => n.name === "Mesa")!;
  root.collisionMode = "surface";
  root.walkable = true;
  a.catalogId = "sofa";
  b.catalogId = "table";
  const map = new Map<string, Object3D>();
  const byName = new Map<string, Object3D>();
  scene.traverse((o) => byName.set(o.name, o));
  for (const n of doc.nodes) {
    const o = byName.get(n.name);
    if (o) {
      o.userData.atelierId = n.id;
      map.set(n.id, o);
    }
  }
  const validate = createPlacementValidator(doc, map),
    move = (x: number, z = 0) =>
      new Matrix4().makeTranslation(x, 0.5, z).toArray();
  expect(() => validate({ [a.id]: move(-1, 1) }, true)).not.toThrow();
  expect(() => validate({ [a.id]: move(2.6) }, true)).toThrow(/Límite|suelo/);
  expect(() => validate({ [a.id]: move(9) }, true)).toThrow(/Límite|suelo/);
  expect(() => validate({ [a.id]: move(0.8) }, true)).toThrow(/solapa/);
  expect(() => validate({ [a.id]: move(0), [b.id]: move(0) }, true)).toThrow(
    /solapan/,
  );
  // The authored graph and matrices are untouched by rejected previews.
  expect(sofa.position.x).toBe(-1);
  expect(doc.nodes.find((n) => n.id === a.id)!.matrix[12]).toBe(-1);
  disposeSource(scene);
});
