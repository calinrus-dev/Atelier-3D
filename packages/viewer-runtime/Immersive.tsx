import type { Project } from "../document";
import { XRVariantPanel, type XRSwapCandidate } from "./xr-panel";
import type { LiveEditAction } from "../scene-core/live-edit";
import type { SavedView } from "./PlanNavigator";
import { useEffect, useRef } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import {
  Box3,
  CapsuleGeometry,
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
  document: doc,
  onVariant,
  onLiveEdit,
  swapCandidates,
  onJumpView,
  roomId,
  onReady,
  onActive,
  settings,
  onInteract,
}: {
  document: Project;
  onVariant?: (optionId: string, valueId: string) => void;
  onLiveEdit?: (action: LiveEditAction) => void;
  swapCandidates?: (nodeId: string) => XRSwapCandidate[];
  onJumpView?: (view: SavedView) => void;
  built: BuiltScene | null;
  roomId?: string;
  onReady: (api: XRAction | null) => void;
  onActive: (active: boolean) => void;
  settings: NavigationSettings;
  onInteract?: (id: string) => void;
}) {
  const { gl, camera, scene, invalidate } = useThree();
  const vignette = useRef<Mesh<RingGeometry, MeshBasicMaterial> | null>(null);
  const interactCallback = useRef(onInteract);
  interactCallback.current = onInteract;
  const variantPanel = useRef<XRVariantPanel | null>(null);
  const variantCallback = useRef(onVariant);
  variantCallback.current = onVariant;
  const liveEditCallback = useRef(onLiveEdit);
  liveEditCallback.current = onLiveEdit;
  const swapCandidatesCallback = useRef(swapCandidates);
  swapCandidatesCallback.current = swapCandidates;
  const jumpViewCallback = useRef(onJumpView);
  jumpViewCallback.current = onJumpView;
  useEffect(() => {
    const panel = new XRVariantPanel(doc, {
      chooseVariant: (option, value) =>
        variantCallback.current?.(option, value),
      liveEdit: (action) => liveEditCallback.current?.(action),
      getSwapCandidates: (nodeId) =>
        swapCandidatesCallback.current?.(nodeId) ?? [],
      jumpView: (view) => {
        const m = movement.current;
        if (m) {
          const [px, py, pz] = view.camera.position;
          const [tx, , tz] = view.camera.target;
          m.origin.set(px, Math.max(0, py - 1.65), pz);
          m.yaw = Math.atan2(px - tx, pz - tz);
          const q = new Quaternion().setFromAxisAngle(
            new Vector3(0, 1, 0),
            m.yaw,
          );
          gl.xr.setReferenceSpace(
            m.reference.getOffsetReferenceSpace(
              new XRRigidTransform(
                { x: m.origin.x, y: m.origin.y, z: m.origin.z },
                { x: q.x, y: q.y, z: q.z, w: q.w },
              ).inverse,
            ),
          );
        }
        jumpViewCallback.current?.(view);
      },
    });
    variantPanel.current = panel;
    scene.add(panel.group);
    return () => {
      panel.dispose();
      variantPanel.current = null;
    };
  }, [scene, gl]);
  useEffect(() => {
    variantPanel.current?.updateDocument(doc);
  }, [doc]);
  useEffect(() => {
    const v = new Mesh(
      new RingGeometry(0.32, 2, 64),
      new MeshBasicMaterial({
        color: "black",
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    v.renderOrder = 10000;
    v.visible = false;
    scene.add(v);
    vignette.current = v;
    const grips = [0, 1].map((i) => {
      const grip = gl.xr.getControllerGrip(i),
        geometry = new CapsuleGeometry(0.018, 0.08, 4, 8),
        material = new MeshBasicMaterial({ color: "#708598" }),
        model = new Mesh(geometry, material);
      model.position.y = -0.04;
      model.rotation.x = -0.35;
      model.userData.atelierRuntime = true;
      grip.add(model);
      scene.add(grip);
      return { grip, model, geometry, material };
    });
    return () => {
      v.geometry.dispose();
      v.material.dispose();
      v.removeFromParent();
      vignette.current = null;
      grips.forEach(({ grip, model, geometry, material }) => {
        grip.remove(model);
        grip.removeFromParent();
        geometry.dispose();
        material.dispose();
      });
    };
  }, [scene, gl]);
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
      if (variantPanel.current) variantPanel.current.group.visible = false;
      if (vignette.current) vignette.current.visible = false;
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
    if (
      variantPanel.current?.group.visible &&
      variantPanel.current.group.position.distanceTo(eye) > 3
    )
      variantPanel.current.group.visible = false;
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
            const heightChange = m.destination.y - m.origin.y;
            m.origin.y = m.destination.y;
            eye.y += heightChange;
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
          while (object && !object.userData.atelierId)
            object = object.parent ?? undefined;
          const panel = variantPanel.current,
            panelHit = panel?.hit(ray),
            panelFirst = panelHit && (!hit || panelHit.distance < hit.distance);
          if (pointer.current && !m.aiming) {
            pointer.current.group.visible = true;
            pointer.current.ring.visible = false;
            pointer.current.line.material.color.set(
              panelFirst || object ? "#a5c9ff" : "#667888",
            );
            pointer.current.line.geometry.setFromPoints([
              ray.ray.origin,
              panelFirst
                ? panelHit.point
                : (hit?.point ?? ray.ray.at(2, new Vector3())),
            ]);
          }
          if (pressed && !triggerHeld.current) {
            if (panelFirst) panel?.activate(panelHit.object as Mesh);
            else if (object) {
              onInteract(object.userData.atelierId);
              if (onVariant || onLiveEdit || (doc.views?.length ?? 0) > 0)
                panel?.open(object.userData.atelierId, eye, headRotation);
            }
            const actuator = source.gamepad.hapticActuators?.[0];
            if ((panelFirst || object) && typeof actuator?.pulse === "function")
              void actuator.pulse(0.2, 30).catch(() => {});
          }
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
    if (vignette.current) {
      const v = vignette.current,
        target =
          settings.xrVignette &&
          settings.xrMove === "continuous" &&
          m.velocity.length() > 0.05
            ? 0.78
            : 0;
      v.material.opacity +=
        (target - v.material.opacity) *
        (1 - Math.exp(-8 * Math.min(delta, 0.1)));
      v.visible = v.material.opacity > 0.01;
      v.position
        .copy(eye)
        .add(new Vector3(0, 0, -0.45).applyQuaternion(headRotation));
      v.quaternion.copy(headRotation);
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
            !o.userData.referenceImage &&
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
        optionalFeatures: ["bounded-floor", "hand-tracking"],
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
      const select = (event: XRInputSourceEvent) => {
        if (event.inputSource.gamepad?.mapping === "xr-standard") return;
        const built = latest.current.built,
          reference = gl.xr.getReferenceSpace();
        if (!built || !reference) return;
        const pose = event.frame.getPose(
          event.inputSource.targetRaySpace,
          reference,
        );
        if (!pose) return;
        const p = pose.transform.position,
          q = pose.transform.orientation,
          ray = new Raycaster(
            new Vector3(p.x, p.y, p.z),
            new Vector3(0, 0, -1).applyQuaternion(
              new Quaternion(q.x, q.y, q.z, q.w),
            ),
            0,
            5,
          );
        const hit = ray.intersectObject(built.group, true).find((h) => {
            let o: import("three").Object3D | null = h.object;
            while (o) {
              if (!o.visible) return false;
              o = o.parent;
            }
            return true;
          }),
          panel = variantPanel.current,
          panelHit = panel?.hit(ray);
        if (panelHit && (!hit || panelHit.distance < hit.distance)) {
          panel?.activate(panelHit.object as Mesh);
          return;
        }
        let object = hit?.object;
        while (object && !object.userData.atelierId)
          object = object.parent ?? undefined;
        if (object) {
          interactCallback.current?.(object.userData.atelierId);
          if (
            variantCallback.current ||
            liveEditCallback.current ||
            jumpViewCallback.current
          ) {
            const viewer = gl.xr.getCamera();
            panel?.open(
              object.userData.atelierId,
              viewer.getWorldPosition(new Vector3()),
              viewer.getWorldQuaternion(new Quaternion()),
            );
          }
        }
      };
      s.addEventListener("select", select);
      restore = () => {
        s.removeEventListener("select", select);
        gl.xr.enabled = false;
        if (variantPanel.current) variantPanel.current.group.visible = false;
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
