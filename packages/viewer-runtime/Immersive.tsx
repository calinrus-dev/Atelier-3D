import { useEffect, useRef } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import {
  Box3,
  Vector3,
  Quaternion,
  Group,
  Line,
  BufferGeometry,
  LineBasicMaterial,
  Mesh,
  RingGeometry,
  MeshBasicMaterial,
  DoubleSide,
  Euler,
  Raycaster,
} from "three";
import { walkStart, walkStep, xrAxes } from "./walking";
import type { BuiltScene } from "./Viewport";
import { diagnoseXR, type XRDiagnosis } from "./xr-capability";
import type { NavigationSettings } from "./interaction";
import { dampVelocity, teleportArc } from "./locomotion";
export interface XRAction {
  supported: boolean;
  active: boolean;
  enter: () => Promise<void>;
  exit: () => Promise<void>;
  check: () => Promise<XRDiagnosis>;
  message?: string;
}
export function Immersive({
  built,
  roomId,
  onReady,
  onActive,
  settings,
  onInteract,
}: {
  built: BuiltScene | null;
  roomId?: string;
  onReady: (api: XRAction | null) => void;
  onActive: (active: boolean) => void;
  settings: NavigationSettings;
  onInteract?: (id: string) => void;
}) {
  const { gl, camera, scene, invalidate } = useThree();
  const triggerHeld = useRef(true),
    interactRay = useRef(new Raycaster());
  const latest = useRef({ built, roomId });
  latest.current = { built, roomId };
  const movement = useRef<{
    reference: XRReferenceSpace;
    origin: Vector3;
    yaw: number;
    latched: boolean;
    velocity: Vector3;
    aiming: boolean;
    destination: Vector3 | null;
    calibrate: boolean;
    entryYaw: number;
  } | null>(null);
  const pointer = useRef<{
    group: Group;
    line: Line<BufferGeometry, LineBasicMaterial>;
    ring: Mesh<RingGeometry, MeshBasicMaterial>;
  } | null>(null);
  useEffect(() => {
    const group = new Group(),
      line = new Line(
        new BufferGeometry(),
        new LineBasicMaterial({ color: "#93d9a6", depthTest: false }),
      ),
      ring = new Mesh(
        new RingGeometry(0.18, 0.23, 32),
        new MeshBasicMaterial({
          color: "#93d9a6",
          side: DoubleSide,
          depthTest: false,
        }),
      );
    ring.rotation.x = -Math.PI / 2;
    line.renderOrder = ring.renderOrder = 100;
    group.add(line, ring);
    group.visible = false;
    scene.add(group);
    pointer.current = { group, line, ring };
    return () => {
      scene.remove(group);
      line.geometry.dispose();
      line.material.dispose();
      ring.geometry.dispose();
      ring.material.dispose();
      pointer.current = null;
    };
  }, [scene]);
  useFrame((_, delta, frame) => {
    const m = movement.current,
      s = gl.xr.getSession();
    if (pointer.current) pointer.current.group.visible = false;
    if (!m || !s || !built || s.visibilityState !== "visible") {
      if (m) {
        m.velocity.set(0, 0, 0);
        m.aiming = false;
        m.destination = null;
        m.latched = true;
        triggerHeld.current = true;
      }
      return;
    }
    const viewer = gl.xr.getCamera();
    const worldReference = gl.xr.getReferenceSpace();
    const viewerPose = worldReference && frame?.getViewerPose(worldReference);
    const orientation = viewerPose?.transform.orientation;
    const headRotation = orientation
      ? new Quaternion(
          orientation.x,
          orientation.y,
          orientation.z,
          orientation.w,
        )
      : viewer.getWorldQuaternion(new Quaternion());
    const head = viewerPose?.transform.position;
    const eye = head
      ? new Vector3(head.x, head.y, head.z)
      : viewer.getWorldPosition(new Vector3());
    let changed = false;
    if (m.calibrate && frame) {
      const raw = frame.getViewerPose(m.reference);
      if (raw) {
        const p = raw.transform.position,
          q = raw.transform.orientation;
        m.yaw =
          m.entryYaw -
          new Euler().setFromQuaternion(
            new Quaternion(q.x, q.y, q.z, q.w),
            "YXZ",
          ).y;
        const horizontal = new Vector3(p.x, 0, p.z).applyAxisAngle(
          new Vector3(0, 1, 0),
          m.yaw,
        );
        m.origin.sub(horizontal);
        m.calibrate = false;
        changed = true;
        eye
          .copy(m.origin)
          .add(
            new Vector3(p.x, p.y, p.z).applyAxisAngle(
              new Vector3(0, 1, 0),
              m.yaw,
            ),
          );
      }
    }
    let leftPresent = false,
      rightPresent = false;
    for (const source of s.inputSources) {
      if (source.gamepad?.mapping !== "xr-standard") continue;
      const [x, z] = xrAxes(source);
      if (source.handedness === "left") leftPresent = true;
      if (source.handedness === "left" && settings.xrMove === "teleport") {
        const pressed = source.gamepad.buttons[0]?.pressed === true;
        const reference = gl.xr.getReferenceSpace();
        const pose =
          reference && frame?.getPose(source.targetRaySpace, reference);
        if (pressed && pose && pointer.current) {
          const p = pose.transform.position,
            q = pose.transform.orientation;
          const arc = teleportArc(
            built.group,
            new Vector3(p.x, p.y, p.z),
            new Vector3(0, 0, -1).applyQuaternion(
              new Quaternion(q.x, q.y, q.z, q.w),
            ),
            m.origin.y,
            Math.max(0.8, eye.y - m.origin.y),
          );
          m.destination = arc.target;
          m.aiming = true;
          pointer.current.group.visible = true;
          pointer.current.line.geometry.setFromPoints(arc.points);
          pointer.current.line.material.color.set(
            arc.target ? "#93d9a6" : "#de977d",
          );
          pointer.current.ring.visible = !!arc.target;
          if (arc.target)
            pointer.current.ring.position
              .copy(arc.target)
              .add(new Vector3(0, 0.015, 0));
        } else if (!pressed && m.aiming) {
          if (m.destination) {
            m.origin.x += m.destination.x - eye.x;
            m.origin.z += m.destination.z - eye.z;
            eye.x = m.destination.x;
            eye.z = m.destination.z;
            changed = true;
          }
          m.aiming = false;
          m.destination = null;
        } else if (!pose) {
          m.aiming = false;
          m.destination = null;
        }
      }
      if (source.handedness === "left" && settings.xrMove === "continuous") {
        const forward = new Vector3(0, 0, -1).applyQuaternion(headRotation);
        forward.y = 0;
        forward.normalize();
        const right = new Vector3(-forward.z, 0, forward.x);
        const desired = forward
          .multiplyScalar(-z)
          .addScaledVector(right, x)
          .clampLength(0, 1)
          .multiplyScalar(settings.walkSpeed);
        if (!x && !z) m.velocity.set(0, 0, 0);
        else dampVelocity(m.velocity, desired, delta);
        const offset = m.velocity.clone().multiplyScalar(Math.min(delta, 0.05));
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
        rightPresent = true;
        const pressed = source.gamepad.buttons[0]?.pressed === true,
          reference = gl.xr.getReferenceSpace(),
          pose = reference && frame?.getPose(source.targetRaySpace, reference);
        if (pose && onInteract) {
          const p = pose.transform.position,
            q = pose.transform.orientation,
            ray = interactRay.current;
          ray.set(
            new Vector3(p.x, p.y, p.z),
            new Vector3(0, 0, -1).applyQuaternion(
              new Quaternion(q.x, q.y, q.z, q.w),
            ),
          );
          ray.far = 5;
          const hit = ray.intersectObject(built.group, true).find((h) => {
            let n: import("three").Object3D | null = h.object;
            while (n) {
              if (!n.visible) return false;
              n = n.parent;
            }
            return true;
          });
          let object = hit?.object;
          while (object && !object.userData.atelierBehavior?.enabled)
            object = object.parent ?? undefined;
          if (object && hit && pointer.current && !m.aiming) {
            pointer.current.group.visible = true;
            pointer.current.ring.visible = false;
            pointer.current.line.material.color.set("#a5c9ff");
            pointer.current.line.geometry.setFromPoints([
              ray.ray.origin,
              hit.point,
            ]);
          }
          if (pressed && !triggerHeld.current && object)
            onInteract(object.userData.atelierId);
        }
        triggerHeld.current = pressed;
        if (Math.abs(x) < 0.25) m.latched = false;
        if (
          (settings.xrTurn === "snap" && Math.abs(x) > 0.65 && !m.latched) ||
          (settings.xrTurn === "smooth" && x)
        ) {
          const turn =
            settings.xrTurn === "snap"
              ? (-Math.sign(x) * settings.xrAngle * Math.PI) / 180
              : (-x * Math.min(delta, 0.05) * Math.PI) / 3;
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
    if (!rightPresent) triggerHeld.current = true;
    if (!leftPresent) {
      m.aiming = false;
      m.destination = null;
      m.velocity.set(0, 0, 0);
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
    const policyDoc = document as Document & {
      permissionsPolicy?: { allowsFeature: (name: string) => boolean };
      featurePolicy?: { allowsFeature: (name: string) => boolean };
    };
    const policy = policyDoc.permissionsPolicy ?? policyDoc.featurePolicy;
    const diagnose = () =>
      diagnoseXR(
        window.isSecureContext,
        xr,
        policy?.allowsFeature("xr-spatial-tracking") ?? true,
      );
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
      const { built, roomId } = latest.current;
      // Request the session in the click's activation turn, without awaiting a
      // second capability probe. Support is refreshed separately by publish().
      if (!xr) throw Error((await diagnose()).message);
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
        center.x = camera.position.x;
        center.z = camera.position.z;
      }
      if (built) {
        const baseY = center.y;
        const room = roomId ? built.map.get(roomId) : undefined;
        center.copy(
          walkStart(
            built.group,
            room ?? built.group,
            center.clone().add(new Vector3(0, 1.65, 0)),
            baseY,
            1.65,
          ),
        );
        center.y = baseY;
      }
      const s = await xr.requestSession("immersive-vr", {
        requiredFeatures: ["local-floor"],
        optionalFeatures: ["bounded-floor"],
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
            velocity: new Vector3(),
            aiming: false,
            destination: null,
            calibrate: true,
            entryYaw: new Euler().setFromQuaternion(rot, "YXZ").y,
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
      const diagnosis = await diagnose();
      if (!disposed)
        onReady({
          supported: diagnosis.state === "ready",
          active: !!session,
          enter,
          exit: async () => {
            await session?.end();
          },
          check: async () => {
            const d = await diagnose();
            await publish();
            return d;
          },
          message: diagnosis.state === "ready" ? undefined : diagnosis.message,
        });
    };
    void publish();
    const changed = () => void publish();
    xr?.addEventListener("devicechange", changed);
    return () => {
      xr?.removeEventListener("devicechange", changed);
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
  }, [gl, camera, onReady, onActive, invalidate]);
  return null;
}
