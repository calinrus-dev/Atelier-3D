import {
  BoxGeometry,
  BufferGeometry,
  Matrix4,
  Mesh,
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
export function roomGeometry(config: RoomConfig, node: SceneNode) {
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
    return e.horizontal
      ? block(e.x + u, y, e.z + (outward * t) / 2, w, height, depth)
      : block(e.x + (outward * t) / 2, y, e.z + u, depth, height, w);
  };
  if (role === "floor" || role === "ceiling") {
    for (const c of tiles)
      parts.push(
        block(
          c.x + c.width / 2,
          role === "floor" ? -0.06 : h + t / 2,
          c.z + c.depth / 2,
          c.width,
          role === "floor" ? 0.12 : t,
          c.depth,
        ),
      );
    // Half-thickness thresholds meet at the middle of a shared wall.
    for (const e of edges) {
      const sign=e.side==="north"||e.side==="west"?-1:1;
      parts.push(e.horizontal ? block(e.x+e.length/2,role==="floor"?-.06:h+t/2,e.z+sign*t/4,e.length,role==="floor"?.12:t,t/2) : block(e.x+sign*t/4,role==="floor"?-.06:h+t/2,e.z+e.length/2,t/2,role==="floor"?.12:t,e.length));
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
        const trim = 0.035,
          make = (g: BufferGeometry, glass = false) => {
            const mesh = new Mesh(
              g,
              new MeshStandardMaterial({
                color: glass ? "#b3d1db" : "#bfb6a5",
                roughness: glass ? 0.08 : 0.55,
                metalness: glass ? 0 : 0.25,
                transparent: glass,
                opacity: glass ? 0.2 : 1,
                depthWrite: !glass,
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
              edgeBlock(
                e,
                u,
                o.sill + o.height / 2,
                trim,
                o.height + trim,
                t + 0.02,
              ),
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
