import {
  Box3,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  Group,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  Vector3,
  type Object3D,
} from "three";
import type { Environment } from "../document/environment";

export type ExteriorContextKind = NonNullable<Environment["exteriorContext"]>;

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function groundTexture(kind: Exclude<ExteriorContextKind, "none">): DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const rand = seeded(kind === "garden" ? 1031 : kind === "urban" ? 2089 : 3011);
  const base = new Color(
    kind === "garden" ? "#5d7348" : kind === "urban" ? "#6c6e72" : "#bfb8a8",
  );
  const accent = new Color(
    kind === "garden" ? "#4b6139" : kind === "urban" ? "#5b5d61" : "#aba291",
  );
  const c = new Color();

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Grain is centred so the average stays on the authored colour.
      let mix = (rand() - 0.5) * 0.45;
      if (kind === "courtyard" && (x % 32 === 0 || y % 32 === 0)) mix = 0.85;
      if (kind === "urban" && (x % 64 < 2 || y % 64 < 2)) mix = 0.7;
      c.copy(base).lerp(accent, mix).convertLinearToSRGB();
      const i = (y * size + x) * 4;
      data[i] = Math.round(c.r * 255);
      data[i + 1] = Math.round(c.g * 255);
      data[i + 2] = Math.round(c.b * 255);
      data[i + 3] = 255;
    }
  }

  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.repeat.set(18, 18);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  // Seen at grazing angles through windows; the renderer clamps it to the GPU limit.
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Render-only exterior terrain, instanced vegetation, and optional urban horizon silhouettes
 * placed outside the authored building bounds for natural window sightlines and reflections.
 */
export function exteriorContextRig(
  root: Object3D,
  environment: Environment,
  bounds?: Box3,
) {
  const kind = environment.exteriorContext ?? "none";
  if (kind === "none") return null;

  const box = bounds ?? new Box3().setFromObject(root);
  if (box.isEmpty()) return null;

  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const halfX = size.x / 2;
  const halfZ = size.z / 2;
  const baseY = box.min.y - 0.015;
  const span = Math.max(48, Math.max(size.x, size.z) * 5);

  const group = new Group();
  group.name = "ExteriorContext";
  group.userData.atelierRuntime = true;

  const disposables: { dispose(): void }[] = [];
  const tex = groundTexture(kind);
  disposables.push(tex);

  const groundGeo = new PlaneGeometry(span, span);
  const groundMat = new MeshStandardMaterial({
    map: tex,
    roughness: kind === "courtyard" ? 0.86 : 0.94,
    metalness: 0,
  });
  disposables.push(groundGeo, groundMat);
  const ground = new Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(center.x, baseY, center.z);
  ground.receiveShadow = true;
  ground.userData.atelierRuntime = true;
  group.add(ground);

  const rand = seeded(kind === "garden" ? 4219 : kind === "urban" ? 7103 : 5527);
  const treeCount = kind === "garden" ? 28 : kind === "courtyard" ? 12 : 10;
  const clearance = 2.4;

  const trunkGeo = new CylinderGeometry(0.11, 0.16, 1.8, 7);
  const trunkMat = new MeshStandardMaterial({ color: "#685341", roughness: 0.92 });
  const crownGeo = new ConeGeometry(1.05, 2.7, 7);
  const crownMat = new MeshStandardMaterial({
    color: kind === "garden" ? "#4e6f42" : "#5c7450",
    roughness: 0.85,
  });
  disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

  const trunks = new InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = crowns.castShadow = true;
  trunks.receiveShadow = crowns.receiveShadow = true;
  trunks.userData.atelierRuntime = crowns.userData.atelierRuntime = true;

  const dummy = new Matrix4();
  const pos = new Vector3();
  const quat = new Quaternion();
  const scl = new Vector3();
  const color = new Color();

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const minRadius = Math.hypot(halfX, halfZ) + clearance;
    const radius = minRadius + 1.2 + rand() * (kind === "garden" ? 11 : 7);
    const x = center.x + Math.cos(angle) * radius;
    const z = center.z + Math.sin(angle) * radius;
    const scale = 0.72 + rand() * 0.75;

    quat.setFromAxisAngle(new Vector3(0, 1, 0), rand() * Math.PI * 2);
    scl.set(scale, scale, scale);
    pos.set(x, baseY + 0.9 * scale, z);
    dummy.compose(pos, quat, scl);
    trunks.setMatrixAt(i, dummy);

    pos.set(x, baseY + 2.55 * scale, z);
    scl.set(scale * (0.85 + rand() * 0.35), scale, scale * (0.85 + rand() * 0.35));
    dummy.compose(pos, quat, scl);
    crowns.setMatrixAt(i, dummy);

    color.setHSL(0.26 + (rand() - 0.5) * 0.05, 0.28 + rand() * 0.14, 0.32 + rand() * 0.12);
    crowns.setColorAt(i, color);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  disposables.push(trunks, crowns);
  group.add(trunks, crowns);

  if (kind === "urban") {
    const blockCount = 18;
    const blockGeo = new BoxGeometry(1, 1, 1);
    const blockMat = new MeshStandardMaterial({
      color: "#b7bcc2",
      roughness: 0.78,
      metalness: 0.08,
    });
    disposables.push(blockGeo, blockMat);
    const blocks = new InstancedMesh(blockGeo, blockMat, blockCount);
    blocks.castShadow = true;
    blocks.receiveShadow = true;
    blocks.userData.atelierRuntime = true;

    for (let i = 0; i < blockCount; i++) {
      const angle = (i / blockCount) * Math.PI * 2 + (rand() - 0.5) * 0.15;
      const dist = Math.hypot(halfX, halfZ) + 14 + rand() * 12;
      const w = 5 + rand() * 7;
      const d = 5 + rand() * 7;
      const h = 7 + rand() * 16;
      pos.set(center.x + Math.cos(angle) * dist, baseY + h / 2, center.z + Math.sin(angle) * dist);
      quat.setFromAxisAngle(new Vector3(0, 1, 0), rand() * 0.4);
      scl.set(w, h, d);
      dummy.compose(pos, quat, scl);
      blocks.setMatrixAt(i, dummy);
    }
    blocks.instanceMatrix.needsUpdate = true;
    disposables.push(blocks);
    group.add(blocks);
  }

  return {
    group,
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
    },
  };
}
