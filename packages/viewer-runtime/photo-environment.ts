import {
  Color,
  DataUtils,
  InstancedMesh,
  Matrix4,
  Mesh,
  MathUtils,
  type DataTexture,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type Scene,
} from "three";
import { GradientEquirectTexture } from "three-gpu-pathtracer";
import type { Project } from "../document";
import { environments, type Environment } from "../document/environment";
import { getEnvironmentTexture } from "../scene-core/environment-texture";
import { exteriorContextRig } from "../scene-core/exterior-context";
import { skyTexture } from "../scene-core/sky-radiance";
import { applyBackdrop, contrastBackdrop, sceneExposure } from "./lighting";

type Releases = (() => void)[];

/** The path tracer has no instancing: replace every instance with a plain mesh. */
export function expandInstances(
  instances: InstancedMesh[],
  releases: Releases,
) {
  for (const instance of instances) {
    for (let i = 0; i < instance.count; i++) {
      const mesh = new Mesh(instance.geometry, instance.material),
        matrix = new Matrix4();
      if (instance.instanceColor) {
        const tint = new Color();
        instance.getColorAt(i, tint);
        const tinted = (source: Material) => {
          const material = source.clone() as MeshStandardMaterial;
          material.color.multiply(tint);
          releases.push(() => material.dispose());
          return material;
        };
        mesh.material = Array.isArray(instance.material)
          ? instance.material.map(tinted)
          : tinted(instance.material);
      }
      instance.getMatrixAt(i, matrix);
      mesh.matrix.copy(instance.matrix).multiply(matrix);
      mesh.matrixAutoUpdate = false;
      mesh.visible = instance.visible;
      instance.parent?.add(mesh);
      releases.push(() => mesh.removeFromParent());
    }
    instance.visible = false;
  }
}

/**
 * Light reflected by the scene, without the solar disc: the directional light carries
 * that energy. The path tracer ignores the hemisphere and ambient lights of
 * studioLighting, so this adds the radiance that gives a surface the same irradiance.
 */
function reflectedSky(settings: Environment): DataTexture {
  const texture = skyTexture(settings);
  const data = texture.image.data as Uint16Array;
  const { width, height } = texture.image;
  const above = new Color("#f6f1e7").toArray();
  const below = new Color("#7f897c").toArray();
  const scale = settings.ambient / Math.PI;
  for (let i = 0; i < data.length; i++) {
    const channel = i % 4;
    if (channel === 3) continue;
    const row = Math.floor(i / 4 / width);
    const up = Math.cos(((row + 0.5) / height) * Math.PI);
    // A radiance slope of 3/2 becomes the linear blend of HemisphereLight.
    const fill =
      (above[channel] + below[channel]) / 2 +
      0.75 * (above[channel] - below[channel]) * up +
      0.1;
    data[i] = DataUtils.toHalfFloat(
      DataUtils.fromHalfFloat(data[i]) * settings.reflections + fill * scale,
    );
  }
  return texture;
}

/** Background, sky light and exterior of studioLighting, at the same scene gain. */
export function photoEnvironment(
  scene: Scene,
  root: Object3D,
  lighting: Project["lighting"],
  releases: Releases,
) {
  const settings = lighting?.environment ?? environments.studio;
  // Exposure undoes the scene gain, so exposure 1 gives its inverse.
  const gain =
    1 /
    sceneExposure({
      background: "auto",
      exposure: 1,
      environment: lighting?.environment,
    });
  const custom = getEnvironmentTexture(root);
  const backdrop = contrastBackdrop(root, lighting?.background ?? "auto");
  if (settings.sky)
    releases.push(applyBackdrop(scene, root, backdrop, lighting));
  else {
    scene.background = new Color(backdrop);
    scene.backgroundIntensity = gain;
  }
  if (custom) {
    scene.environment = custom.clone();
    scene.environmentIntensity = (settings.hdrIntensity ?? 1) * gain;
    scene.environmentRotation.y = MathUtils.degToRad(settings.hdrRotation ?? 0);
  } else if (settings.sky) {
    scene.environment = reflectedSky(settings);
    scene.environmentIntensity = gain;
  } else {
    const night = settings.preset === "night";
    const gradient = new GradientEquirectTexture(256);
    gradient.topColor.set(night ? "#182943" : "#d8e7f3");
    gradient.bottomColor.set(night ? "#111620" : "#96958a");
    gradient.update();
    scene.environment = gradient;
    scene.environmentIntensity = settings.ambient * gain;
  }
  const { environment } = scene;
  releases.push(() => environment.dispose());

  const exterior = exteriorContextRig(root, settings);
  if (!exterior) return { gain };
  expandInstances(
    exterior.group.children.filter((o) => o instanceof InstancedMesh),
    releases,
  );
  scene.add(exterior.group);
  exterior.group.updateMatrixWorld(true);
  releases.push(exterior.dispose);
  return { gain, exterior: exterior.group };
}
