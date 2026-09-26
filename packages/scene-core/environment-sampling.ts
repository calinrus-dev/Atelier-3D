import { t as uiText } from "../i18n";
import {
  Color,
  DirectionalLight,
  Group,
  Vector3,
  type DataTexture,
} from "three";

/** Deterministic importance sampling of an equirectangular HDR for diffuse baking.
 * The live renderer and photo renderer use the original environment texture. */
export function environmentBakeLights(
  texture: DataTexture,
  intensity: number,
  rotation: number,
  count = 48,
) {
  const { data, width, height } = texture.image;
  if (!(data instanceof Float32Array) || !width || !height)
    throw Error(
      uiText("El entorno de iluminación requiere datos HDR lineales"),
    );
  const cells: {
    color: Color;
    direction: Vector3;
    energy: number;
    luminance: number;
  }[] = [];
  let total = 0;
  const nx = Math.min(256, width),
    ny = Math.min(128, height),
    solid = ((2 * Math.PI) / nx) * (Math.PI / ny);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const theta = ((y + 0.5) / ny) * Math.PI,
        phi = ((x + 0.5) / nx) * 2 * Math.PI;
      const sx = Math.min(width - 1, Math.floor(((x + 0.5) * width) / nx)),
        sy = Math.min(height - 1, Math.floor(((y + 0.5) * height) / ny)),
        i = (sy * width + sx) * 4;
      const color = new Color().setRGB(data[i], data[i + 1], data[i + 2]),
        lum = Math.max(
          0,
          color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722,
        );
      if (!Number.isFinite(lum))
        throw Error(uiText("El entorno HDR contiene valores inválidos"));
      if (lum < 1e-8) continue;
      total += lum * Math.sin(theta) * solid;
      // HDR pixels are top-to-bottom; Three's equirectangular lookup points +X at u=0.5.
      const direction = new Vector3(
        -Math.sin(theta) * Math.cos(phi),
        Math.cos(theta),
        -Math.sin(theta) * Math.sin(phi),
      );
      direction.applyAxisAngle(new Vector3(0, 1, 0), rotation);
      cells.push({ color, direction, energy: total, luminance: lum });
    }
  const group = new Group();
  let index = 0;
  for (let i = 0; i < count && total > 0; i++) {
    const target = (total * (i + 0.5)) / count;
    while (index < cells.length - 1 && cells[index].energy < target) index++;
    const sample = cells[index],
      light = new DirectionalLight(
        sample.color.clone().multiplyScalar(total / (count * sample.luminance)),
        intensity,
      );
    light.position.copy(sample.direction).multiplyScalar(10);
    light.lookAt(0, 0, 0);
    group.add(light);
  }
  return group;
}
