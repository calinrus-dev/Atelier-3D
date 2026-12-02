import { t as uiText } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
  Box3,
  Matrix4,
  Mesh,
  Object3D,
  Plane,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import type { BuiltScene } from "./Viewport";
import type { GestureSession } from "./interaction";
export type Support = "floor" | "surface" | "wall" | "ceiling";
export interface PlacementRequest {
  object: Object3D;
  support: Support;
  angle: number;
  floorHeight?: number;
  ceilingHeight: number;
  onPlace: (matrix: number[]) => void;
  onCancel: () => void;
  onValidate?: (matrix: number[]) => void;
}
export function Placement({
  request,
  built,
  snap,
  snapStep = 0.05,
  gesture,
  onHint,
}: {
  request: PlacementRequest;
  built: BuiltScene | null;
  snap: boolean;
  snapStep?: number;
  gesture?: GestureSession;
  onHint?: (message: string) => void;
}) {
  const { camera, gl, invalidate } = useThree();
  const ghost = useRef<Object3D>(null);
  const [position, setPosition] = useState<Vector3 | null>(null);
  const quaternion = useRef(new Quaternion()),
    valid = useRef(false);
  const pointer = useRef<{ clientX: number; clientY: number } | null>(null);
  useEffect(() => {
    const object = request.object;
    const materials: import("three").Material[] = [];
    object.traverse((o) => {
      if (o instanceof Mesh) {
        const clone = (m: import("three").Material) => {
          const c = m.clone();
          c.transparent = true;
          c.opacity = 0.62;
          c.depthWrite = false;
          materials.push(c);
          return c;
        };
        o.material = Array.isArray(o.material)
          ? o.material.map(clone)
          : clone(o.material);
        o.castShadow = false;
      }
    });
    return () => materials.forEach((m) => m.dispose());
  }, [request.object]);
  useEffect(() => {
    const canvas = gl.domElement,
      ray = new Raycaster(),
      p = new Vector3(),
      bounds = new Box3().setFromObject(request.object),
      size = bounds.getSize(new Vector3());
    let origin = { x: 0, y: 0 };
    const down = (e: PointerEvent) => {
      origin = { x: e.clientX, y: e.clientY };
      move(e);
    };
    const move = (e: { clientX: number; clientY: number }) => {
      pointer.current = { clientX: e.clientX, clientY: e.clientY };
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          (-(e.clientY - r.top) / r.height) * 2 + 1,
        ),
        camera,
      );
      let hit = false;
      quaternion.current.setFromAxisAngle(
        new Vector3(0, 1, 0),
        (request.angle * Math.PI) / 180,
      );
      if (request.support === "floor")
        hit = !!ray.ray.intersectPlane(
          new Plane(new Vector3(0, 1, 0), -(request.floorHeight ?? 0)),
          p,
        );
      else if (request.support === "ceiling") {
        const plane = new Plane(new Vector3(0, -1, 0), request.ceilingHeight);
        hit = !!ray.ray.intersectPlane(plane, p);
        if (hit) p.y -= size.y;
      } else if (built) {
        const candidates = ray
          .intersectObject(built.group, true)
          .filter((h) => {
            let o: Object3D | null = h.object;
            while (o) {
              if (!o.visible) return false;
              o = o.parent;
            }
            return true;
          });
        const h = candidates.find((h) => {
          const normal = h.face?.normal
            .clone()
            .transformDirection(h.object.matrixWorld);
          return (
            normal &&
            (request.support === "wall"
              ? Math.abs(normal.y) < 0.15
              : normal.y > 0.7)
          );
        });
        if (h) {
          p.copy(h.point);
          hit = true;
          if (request.support === "wall") {
            const normal = h
              .face!.normal.clone()
              .transformDirection(h.object.matrixWorld);
            quaternion.current.setFromUnitVectors(new Vector3(0, 0, 1), normal);
            quaternion.current.multiply(
              new Quaternion().setFromAxisAngle(
                new Vector3(0, 0, 1),
                (request.angle * Math.PI) / 180,
              ),
            );
            p.addScaledVector(normal, size.z / 2 + 0.002);
            p.y -= size.y / 2;
          }
        }
      }
      valid.current = hit && Math.abs(p.x) < 100 && Math.abs(p.z) < 100;
      if (valid.current) {
        if (snap) {
          p.x = Math.round(p.x / snapStep) * snapStep;
          p.z = Math.round(p.z / snapStep) * snapStep;
        }
        setPosition(p.clone());
        try {
          request.onValidate?.(
            new Matrix4()
              .compose(p, quaternion.current, new Vector3(1, 1, 1))
              .toArray(),
          );
          onHint?.(uiText("Clic para colocar · R gira · Esc cancela"));
        } catch (error) {
          valid.current = false;
          onHint?.(String(error).replace(/^Error: /, ""));
        }
        request.object.traverse((o) => {
          if (o instanceof Mesh)
            for (const m of Array.isArray(o.material)
              ? o.material
              : [o.material]) {
              if ("emissive" in m)
                (m as import("three").MeshStandardMaterial).emissive.set(
                  valid.current ? "#000000" : "#662211",
                );
            }
        });
      } else setPosition(null);
      invalidate();
    };
    const up = (e: PointerEvent) => {
      if (
        e.button === 0 &&
        (gesture?.canClick() ?? true) &&
        valid.current &&
        Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 4
      ) {
        e.stopImmediatePropagation();
        request.onPlace(
          new Matrix4()
            .compose(p, quaternion.current, new Vector3(1, 1, 1))
            .toArray(),
        );
      }
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up, true);
    if (pointer.current) move(pointer.current);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up, true);
      onHint?.("");
    };
  }, [request, built, camera, gl, invalidate, snap, snapStep, gesture, onHint]);
  useEffect(() => {
    if (!ghost.current || !position) return;
    ghost.current.position.copy(position);
    ghost.current.quaternion.copy(quaternion.current);
    invalidate();
  }, [position, invalidate]);
  return (
    <group ref={ghost} visible={!!position}>
      <primitive object={request.object} />
    </group>
  );
}
export function WallDrawing({
  onComplete,
  floorHeight = 0,
  height,
  thickness,
  gesture,
}: {
  onComplete: (a: Vector3, b: Vector3) => void;
  floorHeight?: number;
  height: number;
  thickness: number;
  gesture?: GestureSession;
}) {
  const { camera, gl, invalidate } = useThree();
  const [start, setStart] = useState<Vector3 | null>(null),
    [end, setEnd] = useState<Vector3 | null>(null);
  useEffect(() => {
    const canvas = gl.domElement,
      floor = new Plane(new Vector3(0, 1, 0), -floorHeight),
      ray = new Raycaster(),
      point = new Vector3();
    let down = { x: 0, y: 0 };
    const project = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          (-(e.clientY - r.top) / r.height) * 2 + 1,
        ),
        camera,
      );
      if (!ray.ray.intersectPlane(floor, point)) return null;
      point.x = Math.round(point.x * 20) / 20;
      point.z = Math.round(point.z * 20) / 20;
      if (e.shiftKey && start) {
        if (Math.abs(point.x - start.x) > Math.abs(point.z - start.z))
          point.z = start.z;
        else point.x = start.x;
      }
      return point.clone();
    };
    const move = (e: PointerEvent) => {
      setEnd(project(e));
      invalidate();
    };
    const press = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const click = (e: PointerEvent) => {
      if (
        e.button !== 0 ||
        gesture?.canClick() === false ||
        Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4
      )
        return;
      const p = project(e);
      if (!p) return;
      e.stopImmediatePropagation();
      if (!start) setStart(p);
      else if (p.distanceTo(start) >= 0.1) onComplete(start, p);
    };
    canvas.addEventListener("pointerdown", press);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", click, true);
    return () => {
      canvas.removeEventListener("pointerdown", press);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", click, true);
    };
  }, [camera, gl, start, invalidate, onComplete, gesture, floorHeight]);
  if (!start || !end) return null;
  const delta = end.clone().sub(start);
  return (
    <mesh
      position={[(start.x + end.x) / 2, floorHeight + height / 2, (start.z + end.z) / 2]}
      rotation={[0, -Math.atan2(delta.z, delta.x), 0]}
    >
      <boxGeometry args={[delta.length(), height, thickness]} />
      <meshStandardMaterial color="#7cad91" transparent opacity={0.55} />
    </mesh>
  );
}
