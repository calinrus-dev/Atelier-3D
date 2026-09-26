import { BoxGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SceneNode } from "../document";
export function stairGeometry(config: NonNullable<SceneNode["stairs"]>) {
  const { width, height, depth, steps } = config;
  const pieces = Array.from({ length: steps }, (_, i) =>
    new BoxGeometry(width, (height * (i + 1)) / steps, depth / steps).translate(
      0,
      (height * (i + 1)) / steps / 2,
      (depth * (i + 0.5)) / steps,
    ),
  );
  const geometry = mergeGeometries(pieces)!;
  pieces.forEach((g) => g.dispose());
  return geometry;
}
