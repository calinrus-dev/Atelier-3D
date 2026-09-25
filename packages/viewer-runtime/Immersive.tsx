import { useEffect, useRef } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import { Box3, Vector3, Quaternion } from "three";
import { walkStep, xrAxes } from "./walking";
import type { BuiltScene } from "./Viewport";
export interface XRAction {
  supported: boolean;
  active: boolean;
  enter: () => Promise<void>;
  exit: () => Promise<void>;
  message?: string;
}
export function Immersive({
  built,
  roomId,
  onReady,
  onActive,
}: {
  built: BuiltScene | null;
  roomId?: string;
  onReady: (api: XRAction | null) => void;
  onActive: (active: boolean) => void;
}) {
  const { gl, camera, invalidate } = useThree();
  const movement = useRef<{
    reference: XRReferenceSpace;
    origin: Vector3;
    yaw: number;
    latched: boolean;
  } | null>(null);
  useFrame((_, delta) => {
    const m = movement.current,
      s = gl.xr.getSession();
    if (!m || !s || !built) return;
    const viewer = gl.xr.getCamera(),
      eye = viewer.getWorldPosition(new Vector3());
    let changed = false;
    for (const source of s.inputSources) {
      if (source.gamepad?.mapping !== "xr-standard") continue;
      const [x, z] = xrAxes(source);
      if (source.handedness === "left" && (x || z)) {
        const forward = viewer.getWorldDirection(new Vector3());
        forward.y = 0;
        forward.normalize();
        const right = new Vector3(-forward.z, 0, forward.x);
        const offset = forward
          .multiplyScalar(-z)
          .addScaledVector(right, x)
          .clampLength(0, 1)
          .multiplyScalar(Math.min(delta, 0.05) * 1.1);
        const next = walkStep(
          built.group,
          eye,
          offset,
          m.origin.y,
          Math.max(0.8, eye.y - m.origin.y),
        );
        m.origin.add(next.clone().sub(eye));
        eye.copy(next);
        changed = true;
      }
      if (source.handedness === "right") {
        if (Math.abs(x) < 0.25) m.latched = false;
        if (Math.abs(x) > 0.65 && !m.latched) {
          const turn = (-Math.sign(x) * Math.PI) / 4;
          // Rotate around the headset, preserving the user's physical offset.
          m.origin
            .sub(eye)
            .applyAxisAngle(new Vector3(0, 1, 0), turn)
            .add(eye);
          m.yaw += turn;
          m.latched = true;
          changed = true;
        }
      }
    }
    if (changed) {
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), m.yaw);
      gl.xr.setReferenceSpace(
        m.reference.getOffsetReferenceSpace(
          new XRRigidTransform(
            { x: m.origin.x, y: m.origin.y, z: m.origin.z },
            { x: q.x, y: q.y, z: q.z, w: q.w },
          ).inverse,
        ),
      );
    }
  });
  useEffect(() => {
    let disposed = false,
      session: XRSession | null = null;
    const xr = navigator.xr;
    const supported = async () =>
      !!xr && (await xr.isSessionSupported("immersive-vr").catch(() => false));
    let restore: (() => void) | undefined;
    const end = () => {
      movement.current = null;
      session = null;
      restore?.();
      restore = undefined;
      onActive(false);
      invalidate();
      void publish();
    };
    const enter = async () => {
      if (!xr || !(await supported()))
        throw Error(
          "No hay gafas WebXR disponibles en este navegador. Usa la publicación en un navegador compatible.",
        );
      const pos = camera.position.clone(),
        rot = camera.quaternion.clone();
      const floor =
        built &&
        [...built.map.values()].find(
          (o) =>
            o.userData.surfaceRole === "floor" &&
            (!roomId || o.parent?.userData.atelierId === roomId),
        );
      const center = floor
        ? new Box3().setFromObject(floor).getCenter(new Vector3())
        : new Vector3();
      if (floor) {
        const bounds = new Box3().setFromObject(floor);
        center.y = bounds.max.y;
        center.z = bounds.max.z - 0.65;
      }
      const s = await xr.requestSession("immersive-vr", {
        optionalFeatures: ["local-floor", "bounded-floor"],
      });
      if (disposed) {
        await s.end();
        return;
      }
      session = s;
      gl.xr.enabled = true;
      gl.xr.setReferenceSpaceType("local-floor");
      try {
        await gl.xr.setSession(s);
        const reference = gl.xr.getReferenceSpace();
        if (reference) {
          movement.current = {
            reference,
            origin: center.clone(),
            yaw: 0,
            latched: false,
          };
          gl.xr.setReferenceSpace(
            reference.getOffsetReferenceSpace(
              new XRRigidTransform({
                x: -center.x,
                y: -center.y,
                z: -center.z,
              }),
            ),
          );
        }
      } catch (error) {
        await s.end();
        throw error;
      }
      restore = () => {
        camera.position.copy(pos);
        camera.quaternion.copy(rot);
      };
      s.addEventListener("end", end, { once: true });
      onActive(true);
      await publish();
    };
    const publish = async () => {
      const available = await supported();
      if (!disposed)
        onReady({
          supported: available,
          active: !!session,
          enter,
          exit: async () => {
            await session?.end();
          },
          message: available
            ? undefined
            : "WebXR no disponible aquí. Abre la publicación con un navegador y gafas compatibles.",
        });
    };
    void publish();
    return () => {
      disposed = true;
      movement.current = null;
      onReady(null);
      if (session) {
        session.removeEventListener("end", end);
        void session.end();
      }
      restore?.();
      onActive(false);
    };
  }, [gl, camera, built, roomId, onReady, onActive, invalidate]);
  return null;
}
