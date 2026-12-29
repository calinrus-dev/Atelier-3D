import { RectAreaLight } from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import {
  Color,
  Group,
  DirectionalLight,
  Matrix4,
  PointLight,
  SpotLight,
  Vector3,
  type Object3D,
} from "three";
import type { Project } from "../document";
export const MAX_LIGHT_SHADOWS = 8;
/** Correlated colour temperature approximation for the preview, not calibration. */
export function kelvinColor(kelvin: number) {
  const t = Math.max(1800, Math.min(10000, kelvin)) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g =
    t <= 66
      ? 99.4708025861 * Math.log(t) - 161.1195681661
      : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b =
    t >= 66
      ? 255
      : t <= 19
        ? 0
        : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return new Color(
    `rgb(${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(",")})`,
  );
}
export function sceneLights(
  doc: Project,
  root: Group,
  map: Map<string, Object3D>,
) {
  RectAreaLightUniformsLib.init();
  const owned: (PointLight | SpotLight | RectAreaLight)[] = [];
  // WebGL 2 guarantees 16 fragment samplers: four material maps, environment,
  // DFG table, sun and eight lamps leave one for the lightmap. An area light
  // needs two, even when it starts disabled and a switch turns it on later.
  const area = doc.lights?.some((spec) => spec.kind === "area"),
    budget = MAX_LIGHT_SHADOWS - (area ? (doc.bake ? 2 : 1) : 0);
  let shadows = 0;
  for (const spec of doc.lights ?? []) {
    const parent = spec.roomId ? map.get(spec.roomId) : root;
    if (!parent) continue;
    const angle = (spec.angle * Math.PI) / 180,
      color = kelvinColor(spec.kelvin);
    const light =
      spec.kind === "area"
        ? new RectAreaLight(
            color,
            spec.lumens / (Math.PI * (spec.width ?? 1) * (spec.height ?? 1)),
            spec.width ?? 1,
            spec.height ?? 1,
          )
        : spec.kind === "point"
          ? new PointLight(color, spec.lumens / (4 * Math.PI), spec.range, 2)
          : new SpotLight(
              color,
              spec.lumens / (2 * Math.PI * (1 - Math.cos(angle))),
              spec.range,
              angle,
              0.35,
              2,
            );
    light.name = spec.name;
    light.position.fromArray(spec.position);
    light.visible = spec.enabled;
    light.userData.atelierLight = spec.id;
    if (light instanceof RectAreaLight)
      light.lookAt(new Vector3(...spec.target));
    if (light instanceof SpotLight) {
      // glTF encodes a light's direction as local -Z, not a separate target.
      light.quaternion.setFromRotationMatrix(
        new Matrix4().lookAt(
          light.position,
          new Vector3(...spec.target),
          new Vector3(0, 1, 0),
        ),
      );
      light.target.position.set(0, 0, -1);
      light.add(light.target);
    }
    if (!(light instanceof RectAreaLight)) {
      light.castShadow = spec.shadow && spec.enabled && shadows++ < budget;
      light.userData.atelierShadow = light.castShadow;
      light.shadow.mapSize.set(512, 512);
      light.shadow.normalBias = 0.015;
      light.shadow.bias = -0.0001;
      light.shadow.camera.near = 0.05;
      light.shadow.camera.far = spec.range;
    }
    parent.add(light);
    owned.push(light);
  }
  return () =>
    owned.forEach((light) => {
      if (!(light instanceof RectAreaLight)) {
        light.shadow.dispose();
        light.shadow.map = null;
        light.shadow.mapPass = null;
      }
      light.removeFromParent();
      if (light instanceof SpotLight) light.target.removeFromParent();
    });
}
export function roomLightPosition(room?: Object3D) {
  return room
    ? room.localToWorld(new Vector3(0, 2.4, 0))
    : new Vector3(0, 2.4, 0);
}

export function disposeSceneShadows(root: Object3D) {
  root.traverse((o) => {
    if (
      o instanceof PointLight ||
      o instanceof SpotLight ||
      o instanceof DirectionalLight
    ) {
      o.shadow.dispose();
      o.shadow.map = null;
      o.shadow.mapPass = null;
    }
  });
}
