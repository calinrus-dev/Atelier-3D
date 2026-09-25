import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { ModelPart } from "./types";

export function createProceduralModel(parts: ModelPart[]): Group {
  const group = new Group();
  for (const part of parts) {
    const geometry =
      part.shape === "cylinder"
        ? new CylinderGeometry(
            part.dimensions[0],
            part.dimensions[2],
            part.dimensions[1],
            32,
          )
        : part.shape === "sphere"
          ? new SphereGeometry(1, 24, 16)
          : part.radius
            ? new RoundedBoxGeometry(
                ...part.dimensions,
                4,
                Math.min(part.radius, Math.min(...part.dimensions) / 2),
              )
            : new BoxGeometry(...part.dimensions);
    const mesh = new Mesh(geometry, new MeshStandardMaterial());
    mesh.name = part.name;
    mesh.userData.materialId = part.materialId;
    mesh.position.set(...part.position);
    if (part.shape === "sphere") mesh.scale.set(...part.dimensions);
    if (part.rotation) mesh.rotation.set(...part.rotation);
    mesh.visible = part.visible ?? true;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export function disposeProceduralModel(group: Group) {
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    (Array.isArray(object.material)
      ? object.material
      : [object.material]
    ).forEach((material) => material.dispose());
  });
}
