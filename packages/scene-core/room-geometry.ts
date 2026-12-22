import {
  BoxGeometry,
  BufferGeometry,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { RoomConfig, SceneNode } from "../document";
import {
  edgeForOpening,
  roomTiles,
  validateRoomShape,
  type WallEdge,
} from "../document/spatial";

function block(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return new BoxGeometry(w, h, d).translate(x, y, z);
}
/** Rectangular subdivision leaves real holes; no CSG or invisible wall hitbox. */
export function roomGeometry(
  config: RoomConfig,
  node: SceneNode,
  shared: { edge: string; start: number; end: number; gap: number }[] = [],
) {
  validateRoomShape(config);
  const role = node.surfaceRole,
    { tiles, edges } = roomTiles(config),
    parts: BufferGeometry[] = [],
    decorations: Mesh[] = [];
  const t = config.thickness,
    h = config.height;
  const edgeBlock = (
    e: WallEdge,
    u: number,
    y: number,
    w: number,
    height: number,
    depth = t,
  ) => {
    const outward = e.side === "north" || e.side === "west" ? -1 : 1;
    const interval = shared.find(
      (s) => s.edge === e.id && u >= s.start - 1e-6 && u <= s.end + 1e-6,
    );
    const half = interval && depth === t;
    // Keep glass and trim centred on the wall independently of their thickness.
    const cross = (outward * (interval?.gap ?? t)) / (half ? 4 : 2),
      d = half ? interval.gap / 2 : depth;
    return e.horizontal
      ? block(e.x + u, y, e.z + cross, w, height, d)
      : block(e.x + cross, y, e.z + u, d, height, w);
  };
  if (role === "floor" || role === "ceiling") {
    const holes = (config.slabOpenings ?? []).filter(
      (h) => h.surface === "both" || h.surface === role,
    );
    for (const c of tiles) {
      const xs = [
        ...new Set([
          c.x,
          c.x + c.width,
          ...holes
            .flatMap((h) => [h.x, h.x + h.width])
            .filter((x) => x > c.x && x < c.x + c.width),
        ]),
      ].sort((a, b) => a - b);
      const zs = [
        ...new Set([
          c.z,
          c.z + c.depth,
          ...holes
            .flatMap((h) => [h.z, h.z + h.depth])
            .filter((z) => z > c.z && z < c.z + c.depth),
        ]),
      ].sort((a, b) => a - b);
      for (let xi = 0; xi < xs.length - 1; xi++)
        for (let zi = 0; zi < zs.length - 1; zi++) {
          const x = (xs[xi] + xs[xi + 1]) / 2,
            z = (zs[zi] + zs[zi + 1]) / 2;
          if (
            holes.some(
              (h) =>
                x > h.x && x < h.x + h.width && z > h.z && z < h.z + h.depth,
            )
          )
            continue;
          parts.push(
            block(
              x,
              role === "floor" ? -0.06 : h + t / 2,
              z,
              xs[xi + 1] - xs[xi],
              role === "floor" ? 0.12 : t,
              zs[zi + 1] - zs[zi],
            ),
          );
        }
    }
    // Half-thickness thresholds meet at the middle of a shared wall.
    for (const e of edges) {
      const sign = e.side === "north" || e.side === "west" ? -1 : 1;
      parts.push(
        e.horizontal
          ? block(
              e.x + e.length / 2,
              role === "floor" ? -0.06 : h + t / 2,
              e.z + (sign * t) / 4,
              e.length,
              role === "floor" ? 0.12 : t,
              t / 2,
            )
          : block(
              e.x + (sign * t) / 4,
              role === "floor" ? -0.06 : h + t / 2,
              e.z + e.length / 2,
              t / 2,
              role === "floor" ? 0.12 : t,
              e.length,
            ),
      );
    }
  } else
    for (const e of edges.filter((e) => e.side === role)) {
      const openings = (config.openings ?? []).filter(
        (o) => edgeForOpening(edges, o)?.id === e.id,
      );
      const xs = [
        ...new Set([
          0,
          e.length,
          ...openings.flatMap((o) => [o.offset, o.offset + o.width]),
          ...shared
            .filter((s) => s.edge === e.id)
            .flatMap((s) => [s.start, s.end]),
        ]),
      ].sort((a, b) => a - b);
      const ys = [
        ...new Set([
          0,
          h,
          ...openings.flatMap((o) => [o.sill, o.sill + o.height]),
        ]),
      ].sort((a, b) => a - b);
      for (let i = 0; i < xs.length - 1; i++)
        for (let j = 0; j < ys.length - 1; j++) {
          const u = (xs[i] + xs[i + 1]) / 2,
            y = (ys[j] + ys[j + 1]) / 2;
          if (
            openings.some(
              (o) =>
                u > o.offset &&
                u < o.offset + o.width &&
                y > o.sill &&
                y < o.sill + o.height,
            )
          )
            continue;
          parts.push(edgeBlock(e, u, y, xs[i + 1] - xs[i], ys[j + 1] - ys[j]));
        }
      for (const o of openings) {
        if (o.owner === false) continue;
        const trim = 0.035,
          make = (g: BufferGeometry, glass = false) => {
            const mesh = new Mesh(
              g,
              glass
                ? new MeshPhysicalMaterial({
                    color: "#eef6f8",
                    roughness: 0.04,
                    metalness: 0,
                    transmission: 0.9,
                    ior: 1.52,
                    thickness: 0.025,
                    reflectivity: 0.9,
                    clearcoat: 0.35,
                    clearcoatRoughness: 0.04,
                    attenuationColor: "#d9ecef",
                    attenuationDistance: 2.2,
                    envMapIntensity: 1.35,
                    transparent: false,
                  })
                : new MeshStandardMaterial({
                    color: "#bfb6a5",
                    roughness: 0.55,
                    metalness: 0.25,
                  }),
            );
            mesh.name = glass ? "Vidrio" : "Marco";
            mesh.castShadow = !glass;
            mesh.receiveShadow = true;
            decorations.push(mesh);
          };
        if (o.frame) {
          for (const u of [o.offset - trim / 2, o.offset + o.width + trim / 2])
            make(
              edgeBlock(e, u, o.sill + o.height / 2, trim, o.height, t + 0.02),
            );
          make(
            edgeBlock(
              e,
              o.offset + o.width / 2,
              o.sill + o.height + trim / 2,
              o.width + 2 * trim,
              trim,
              t + 0.02,
            ),
          );
          if (o.kind === "window")
            make(
              edgeBlock(
                e,
                o.offset + o.width / 2,
                o.sill - trim / 2,
                o.width + 2 * trim,
                trim,
                t + 0.02,
              ),
            );
        }
        if (o.kind === "window" && o.glass)
          make(
            edgeBlock(
              e,
              o.offset + o.width / 2,
              o.sill + o.height / 2,
              o.width,
              o.height,
              0.012,
            ),
            true,
          );
      }
    }
  const inverse = new Matrix4().fromArray(node.matrix).invert();
  const geometry = parts.length
    ? mergeGeometries(parts, false)!
    : new BufferGeometry();
  parts.forEach((p) => p.dispose());
  geometry.applyMatrix4(inverse);
  // Decorations are children of the wall mesh; store geometry in that mesh's frame.
  decorations.forEach((m) => m.geometry.applyMatrix4(inverse));
  return { geometry, decorations };
}
