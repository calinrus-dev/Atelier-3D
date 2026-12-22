import {
  Box3,
  PlaneGeometry,
  Vector3,
  Quaternion,
  type Object3D,
  type ShaderMaterial,
} from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import type { SceneNode } from "../document";
export const MAX_PLANAR_MIRRORS = 4;

/** Up to four budgeted planar reflection passes per view; additional mirrors keep their PBR material. */
export function mirrorRig(root: Object3D, maxMirrors = MAX_PLANAR_MIRRORS) {
  const targets: Object3D[] = [];
  root.traverse((o) => {
    if (o.userData.atelierMirror?.enabled) targets.push(o);
  });
  const active = targets.slice(0, Math.max(0, maxMirrors));
  const resolution = active.length > 1 ? 512 : 768;
  const mirrors: Reflector[] = [];
  for (const target of active) {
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
      draw.call(reflector, renderer, scene, camera, geo, material, group);
    };
    target.add(reflector);
    mirrors.push(reflector);
  }
  return {
    dispose: () =>
      mirrors.forEach((m) => {
        m.removeFromParent();
        m.geometry.dispose();
        m.dispose();
      }),
    setXR: (active: boolean) =>
      mirrors.forEach((m) => {
        m.visible = !active;
      }),
  };
}
