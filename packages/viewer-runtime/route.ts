import { t as uiText } from "../i18n";
import { Box3, Vector3, type Object3D } from "three";
import type { CameraState } from "../document";
import { capsuleClear } from "../scene-core/spatial-index";
import { floorMeshes, floorAt, supported } from "./walking";
/** Bounded floor search; every retained segment is sampled against the same capsule as walking. */
export async function connectWalkPoints(
  root: Object3D,
  points: CameraState[],
  height: number,
  signal: AbortSignal,
  progress?: (value: number) => void,
) {
  if (points.length < 2 || points.length > 60)
    throw Error(uiText("Guarda entre 2 y 60 puntos."));
  root.updateMatrixWorld(true);
  const floors = floorMeshes(root),
    bounds = new Box3();
  if (!floors.length)
    throw Error(
      uiText("Asigna un suelo a la escena antes de calcular la ruta."),
    );
  for (const f of floors) bounds.union(new Box3().setFromObject(f));
  const clear = (p: Vector3) =>
    supported(floors, p, p.y - height) &&
    capsuleClear(root, p, p.y - height, height);
  const segmentClear = (a: Vector3, b: Vector3) => {
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.08));
    for (let i = 0; i <= n; i++)
      if (!clear(a.clone().lerp(b, i / n))) return false;
    return true;
  };
  const result: CameraState[] = [structuredClone(points[0])];
  for (let part = 0; part < points.length - 1; part++) {
    signal.throwIfAborted();
    const a = new Vector3(...points[part].position),
      b = new Vector3(...points[part + 1].position);
    if (!clear(a) || !clear(b))
      throw Error(
        uiText("El punto {0} no tiene espacio libre.", [
          !clear(a) ? part + 1 : part + 2,
        ]),
      );
    if (segmentClear(a, b)) {
      result.push(structuredClone(points[part + 1]));
      continue;
    }
    const step = 0.2,
      toKey = (x: number, z: number, y: number) =>
        `${x},${z},${Math.round(y * 1000)}`;
    type Cell = {
      x: number;
      z: number;
      y: number;
      g: number;
      f: number;
      parent?: string;
    };
    const cells = new Map<string, Cell>(),
      closed = new Set<string>();
    const heap: Cell[] = [];
    const push = (c: Cell) => {
      heap.push(c);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f <= c.f) break;
        heap[i] = heap[p];
        i = p;
      }
      heap[i] = c;
    };
    const pop = () => {
      const first = heap[0],
        last = heap.pop()!;
      if (heap.length) {
        let i = 0;
        while (true) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
          if (last.f <= heap[c].f) break;
          heap[i] = heap[c];
          i = c;
        }
        heap[i] = last;
      }
      return first;
    };
    const pos = (x: number, z: number, y: number) =>
      new Vector3(a.x + x * step, y, a.z + z * step);
    const start = { x: 0, z: 0, y: a.y, g: 0, f: a.distanceTo(b) };
    cells.set(toKey(0, 0, a.y), start);
    push(start);
    let end: Cell | undefined,
      visits = 0;
    while (heap.length) {
      signal.throwIfAborted();
      const c = pop(),
        key = toKey(c.x, c.z, c.y);
      if (closed.has(key) || cells.get(key) !== c) continue;
      closed.add(key);
      const p = pos(c.x, c.z, c.y);
      if (p.distanceTo(b) < 0.31 && segmentClear(p, b)) {
        end = c;
        break;
      }
      if (++visits > 30000)
        throw Error(
          uiText(
            "La búsqueda supera el área disponible. Añade un punto intermedio.",
          ),
        );
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const x = c.x + dx,
          z = c.z + dz,
          v = pos(x, z, c.y);
        const floor = floorAt(floors, v, c.y - height);
        if (floor === null) continue;
        v.y = floor + height;
        const k = toKey(x, z, v.y);
        if (
          closed.has(k) ||
          v.x < bounds.min.x ||
          v.x > bounds.max.x ||
          v.z < bounds.min.z ||
          v.z > bounds.max.z
        )
          continue;
        const g = c.g + p.distanceTo(v);
        if ((cells.get(k)?.g ?? Infinity) <= g) continue;
        if (!clear(v) || !segmentClear(p, v)) continue;
        const n = { x, z, y: v.y, g, f: g + v.distanceTo(b), parent: key };
        cells.set(k, n);
        push(n);
      }
      if (visits % 60 === 0) {
        progress?.(
          (part + Math.min(0.95, visits / 30000)) / (points.length - 1),
        );
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    if (!end)
      throw Error(
        uiText(
          "No hay paso entre los puntos {0} y {1}. Revisa puertas y mobiliario.",
          [part + 1, part + 2],
        ),
      );
    const path: Vector3[] = [b];
    let c: Cell | undefined = end;
    while (c) {
      path.push(pos(c.x, c.z, c.y));
      c = c.parent ? cells.get(c.parent) : undefined;
    }
    path.reverse();
    let i = 0;
    while (i < path.length - 1) {
      let j = path.length - 1;
      while (j > i + 1 && !segmentClear(path[i], path[j])) j--;
      const p = path[j];
      const target =
        j < path.length - 1
          ? path[Math.min(path.length - 1, j + 1)].clone()
          : new Vector3(...points[part + 1].target);
      result.push({
        position: p.toArray(),
        target: target.toArray(),
        fov: points[part + 1].fov,
      });
      i = j;
      if (result.length > 60)
        throw Error(
          uiText(
            "La ruta necesita más de 60 puntos. Divídela en dos planos de vídeo.",
          ),
        );
    }
    progress?.((part + 1) / (points.length - 1));
  }
  return result;
}
