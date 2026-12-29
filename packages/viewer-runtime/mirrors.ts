import {
  Box3,
  PlaneGeometry,
  Vector3,
  Quaternion,
  type Camera,
  type Object3D,
  type ShaderMaterial,
} from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import type { SceneNode } from "../document";
import { visibleArea } from "./still-quality";
export const MAX_PLANAR_MIRRORS = 4;

/** Part of the frame where a reflector shows its front side. */
function reflectionArea(
  target: Object3D,
  reflector: Reflector,
  camera: Camera,
) {
  for (let o: Object3D | null = target; o; o = o.parent)
    if (!o.visible) return 0;
  reflector.updateMatrix();
  target.updateWorldMatrix(true, false);
  const world = target.matrixWorld.clone().multiply(reflector.matrix),
    normal = new Vector3().setFromMatrixColumn(world, 2);
  const toMirror = new Vector3()
    .setFromMatrixPosition(world)
    .sub(new Vector3().setFromMatrixPosition(camera.matrixWorld));
  if (toMirror.dot(normal) > 0) return 0;
  const { position } = reflector.geometry.attributes;
  // PlaneGeometry stores its corners by rows.
  const corners = [0, 1, 3, 2].map((i) =>
    new Vector3().fromBufferAttribute(position, i).applyMatrix4(world),
  );
  return visibleArea(corners, camera);
}

/**
 * Up to four budgeted planar reflection passes per view; additional mirrors keep their PBR material.
 * The first ones of the document start active; `update` gives the passes to the most visible ones.
 */
export function mirrorRig(root: Object3D, maxMirrors = MAX_PLANAR_MIRRORS) {
  const targets: Object3D[] = [];
  root.traverse((o) => {
    if (o.userData.atelierMirror?.enabled) targets.push(o);
  });
  const limit = Math.max(0, maxMirrors);
  const resolution = Math.min(targets.length, limit) > 1 ? 512 : 768;
  const mirrors: { target: Object3D; reflector: Reflector }[] = [];
  for (const target of targets) {
    const setting = target.userData.atelierMirror as NonNullable<
      SceneNode["mirror"]
    >;
    const clone = target.clone(true);
    clone.matrix.identity();
    clone.matrixAutoUpdate = false;
    clone.updateMatrixWorld(true);
    const box = new Box3().setFromObject(clone);
    if (box.isEmpty()) continue;
    const size = box.getSize(new Vector3()),
      center = box.getCenter(new Vector3());
    const axis =
      setting.axis === "auto"
        ? size.x <= size.y && size.x <= size.z
          ? "x"
          : size.y <= size.z
            ? "y"
            : "z"
        : setting.axis;
    const w = axis === "x" ? size.z : size.x,
      h = axis === "y" ? size.z : size.y;
    if (w < 0.005 || h < 0.005) continue;
    const geometry = new PlaneGeometry(w, h),
      reflector = new Reflector(geometry, {
        textureWidth: resolution,
        textureHeight: resolution,
        color: 0xbac4c0,
        clipBias: 0.003,
        multisample: 0,
      });
    // Reflector's stock shader does not include the renderer's section planes.
    const material = reflector.material as ShaderMaterial;
    material.clipping = true;
    material.vertexShader = material.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\n#include <clipping_planes_pars_vertex>",
      )
      .replace(
        "#include <logdepthbuf_vertex>",
        "#include <logdepthbuf_vertex>\nvec4 mvPosition = modelViewMatrix * vec4(position, 1.0);\n#include <clipping_planes_vertex>",
      );
    material.fragmentShader = material.fragmentShader
      .replace(
        "#include <logdepthbuf_pars_fragment>",
        "#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>",
      )
      .replace(
        "#include <logdepthbuf_fragment>",
        "#include <logdepthbuf_fragment>\n#include <clipping_planes_fragment>",
      );
    const normal = new Vector3(
      axis === "x" ? 1 : 0,
      axis === "y" ? 1 : 0,
      axis === "z" ? 1 : 0,
    ).multiplyScalar(setting.reverse ? -1 : 1);
    reflector.position
      .copy(center)
      .addScaledVector(normal, size[axis] / 2 + 0.0015);
    reflector.quaternion.copy(
      new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal),
    );
    reflector.userData.atelierRuntime = true;
    reflector.name = "Reflejo planar";
    reflector.raycast = () => {};
    const draw = reflector.onBeforeRender;
    reflector.onBeforeRender = (
      renderer,
      scene,
      camera,
      geo,
      material,
      group,
    ) => {
      if (renderer.xr.isPresenting) return;
      // The reduced glass buffer of a supersampled frame is too small for a reflection.
      const scale = renderer.transmissionResolutionScale;
      renderer.transmissionResolutionScale = 1;
      draw.call(reflector, renderer, scene, camera, geo, material, group);
      renderer.transmissionResolutionScale = scale;
    };
    mirrors.push({ target, reflector });
  }
  let active = mirrors.slice(0, limit);
  for (const { target, reflector } of active) target.add(reflector);
  return {
    get count() {
      return active.length;
    },
    /** Ranks the mirrors for this camera; a null size keeps the fixed viewport targets. */
    update(camera: Camera, size: [number, number] | null, samples: number) {
      if (mirrors.length > limit) {
        const areas = new Map(
          mirrors.map((m) => [
            m,
            reflectionArea(m.target, m.reflector, camera),
          ]),
        );
        const next = [...mirrors]
          .sort((a, b) => areas.get(b)! - areas.get(a)!)
          .slice(0, limit);
        for (const mirror of active)
          if (!next.includes(mirror)) {
            mirror.reflector.removeFromParent();
            mirror.reflector.getRenderTarget().dispose();
          }
        for (const mirror of next)
          if (!mirror.reflector.parent) mirror.target.add(mirror.reflector);
        active = next;
      }
      const [width, height] = size ?? [resolution, resolution];
      for (const { reflector } of active) {
        const target = reflector.getRenderTarget();
        if (target.samples !== samples) {
          target.samples = samples;
          target.dispose();
        }
        target.setSize(width, height);
      }
    },
    dispose: () =>
      mirrors.forEach(({ reflector }) => {
        reflector.removeFromParent();
        reflector.geometry.dispose();
        reflector.dispose();
      }),
    setXR: (active: boolean) =>
      mirrors.forEach(({ reflector }) => {
        reflector.visible = !active;
      }),
  };
}
