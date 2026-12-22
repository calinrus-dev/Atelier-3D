import {
  GamepadReader,
  defaultGamepad,
  type GamepadSettings,
  type PadSample,
} from "./gamepad";
import { useCallback, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Box3,
  Euler,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  Raycaster,
  Mesh,
} from "three";
import { capsuleClear } from "../scene-core/spatial-index";
import type { CameraJump } from "./PlanNavigator";
import { walkStep, walkStart } from "./walking";
import { playSound } from "../ui/sound";
import type { BuiltScene } from "./Viewport";
import type { CameraState } from "../document";
import { inputOwnsKeyboard, type GestureSession } from "./interaction";
import { easeInOut, glideDuration } from "./navigation";
export function WalkControls({
  gamepad = defaultGamepad,
  onGamepadAction,
  built,
  height,
  roomId,
  onCamera,
  gesture,
  sensitivity,
  speed = 1.3,
  disabled,
  organic = false,
  jump,
  onError,
}: {
  gamepad?: GamepadSettings;
  onGamepadAction?: (action: string) => void;
  built: BuiltScene | null;
  height: number;
  roomId?: string;
  onCamera?: (c: CameraState) => void;
  gesture: GestureSession;
  sensitivity: number;
  speed?: number;
  disabled?: boolean;
  organic?: boolean;
  jump?: CameraJump;
  onError?: (message: string) => void;
}) {
  const { camera, gl, invalidate } = useThree();
  const pad = useRef<PadSample | null>(null),
    padAction = useRef(onGamepadAction);
  padAction.current = onGamepadAction;
  useEffect(() => {
    const reader = new GamepadReader();
    let frame = 0;
    const poll = () => {
      let current: Gamepad | null = null;
      try {
        current =
          Array.from(navigator.getGamepads?.() ?? []).find(
            (p) => p?.connected && p.mapping !== "xr-standard",
          ) ?? null;
      } catch {}
      // Walking owns the controller while its window is active. Toolbar
      // buttons must not require a second click on the canvas to resume.
      const viewport = gl.domElement.closest(".scene-viewport");
      const focused =
        !!viewport?.getClientRects().length &&
        !inputOwnsKeyboard(document.activeElement) &&
        !Array.from(
          document.querySelectorAll(
            '[role="dialog"], .command-popover, .context-menu',
          ),
        ).some((element) => element.getClientRects().length > 0);
      const sample = reader.read(
        current,
        gamepad,
        !disabled &&
          !document.hidden &&
          document.hasFocus() &&
          focused &&
          !gl.xr.isPresenting,
      );
      const moved =
        sample.moveX || sample.moveY || sample.lookX || sample.lookY;
      if (
        moved ||
        sample.actions.length ||
        pad.current?.moveX ||
        pad.current?.moveY ||
        pad.current?.lookX ||
        pad.current?.lookY
      )
        invalidate();
      pad.current = sample;
      for (const action of sample.actions) padAction.current?.(action);
      frame = requestAnimationFrame(poll);
    };
    frame = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(frame);
      pad.current = null;
    };
  }, [gamepad, disabled, gl, invalidate]);
  const keys = useRef(new Set<string>()),
    look = useRef(new Euler(0, 0, 0, "YXZ"));
  const initialized = useRef(false),
    baseY = useRef(0);
  const walked = useRef(0),
    footRay = useRef(new Raycaster());
  const initializedRoom = useRef<string | undefined>(undefined);
  const last = useRef(0),
    stride = useRef(0);
  const velocity = useRef(new Vector3());
  const latestCamera = useRef(onCamera);
  latestCamera.current = onCamera;
  const publish = useCallback(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    last.current = performance.now();
    latestCamera.current?.({
      position: camera.position.toArray(),
      target: camera.position
        .clone()
        .add(camera.getWorldDirection(new Vector3()))
        .toArray(),
      fov: camera.fov,
    });
  }, [camera]);
  useEffect(() => {
    if (
      !(camera instanceof PerspectiveCamera) ||
      !built ||
      (initialized.current && initializedRoom.current === roomId)
    )
      return;
    const floor = [...built.map.values()].find(
      (o) =>
        o.userData.surfaceRole === "floor" &&
        !o.userData.referenceImage &&
        (!roomId || o.parent?.userData.atelierId === roomId),
    );
    const bounds = new Box3().setFromObject(floor ?? built.group),
      center = bounds.getCenter(new Vector3());
    baseY.current = floor ? bounds.max.y : Math.max(0, bounds.min.y);
    camera.position.set(center.x, baseY.current + height, bounds.max.z - 0.65);
    camera.rotation.set(0, 0, 0, "YXZ");
    look.current.set(0, 0, 0, "YXZ");
    const room = roomId && built.map.get(roomId);
    if (room && room.userData.roomConfig) {
      camera.position.copy(
        room.localToWorld(
          new Vector3(0, height, room.userData.roomConfig.depth / 2 - 0.65),
        ),
      );
      camera.quaternion.copy(room.getWorldQuaternion(camera.quaternion));
      look.current.setFromQuaternion(camera.quaternion, "YXZ");
    }
    try {
      camera.position.copy(
        walkStart(
          built.group,
          room || built.group,
          camera.position,
          baseY.current,
          height,
        ),
      );
    } catch (error) {
      onError?.(String(error));
      return;
    }
    if (camera instanceof PerspectiveCamera) {
      camera.fov = 65;
      camera.updateProjectionMatrix();
    }
    initialized.current = true;
    initializedRoom.current = roomId;
    publish();
    invalidate();
  }, [built, camera, height, roomId, invalidate, publish, onError]);
  const appliedJump = useRef("");
  const walkGlide = useRef<null | {
    start: number;
    fromPos: Vector3;
    toPos: Vector3;
    fromQuat: Quaternion;
    toQuat: Quaternion;
    fromFov: number;
    toFov: number;
    targetFloor: number;
  }>(null);
  useEffect(() => {
    if (
      !jump ||
      !built ||
      !(camera instanceof PerspectiveCamera) ||
      appliedJump.current === jump.id
    )
      return;
    appliedJump.current = jump.id;
    const eye = new Vector3(...jump.camera.position),
      floor = jump.floor ?? eye.y - height;
    if (!capsuleClear(built.group, eye, floor, height)) {
      onError?.(
        "La vista guardada está ocupada. Libera el punto de cámara antes de recorrerlo.",
      );
      return;
    }
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const targetCam = camera.clone();
    targetCam.position.copy(eye);
    targetCam.lookAt(new Vector3(...jump.camera.target));
    velocity.current.set(0, 0, 0);
    keys.current.clear();

    if (
      !reducedMotion &&
      !jump.instant &&
      initialized.current &&
      camera.position.distanceTo(eye) > 0.05
    ) {
      walkGlide.current = {
        start: performance.now(),
        fromPos: camera.position.clone(),
        toPos: eye,
        fromQuat: camera.quaternion.clone(),
        toQuat: targetCam.quaternion.clone(),
        fromFov: camera.fov,
        toFov: jump.camera.fov,
        targetFloor: floor,
      };
      invalidate();
      return;
    }

    walkGlide.current = null;
    baseY.current = floor;
    camera.position.copy(eye);
    camera.quaternion.copy(targetCam.quaternion);
    look.current.setFromQuaternion(camera.quaternion, "YXZ");
    camera.fov = jump.camera.fov;
    camera.updateProjectionMatrix();
    publish();
    invalidate();
  }, [jump, built, camera, height, publish, invalidate, onError]);
  useEffect(() => {
    if (initialized.current) {
      camera.position.y = baseY.current + height;
      publish();
      invalidate();
    }
  }, [height, camera, invalidate, publish]);
  useEffect(() => {
    const canvas = gl.domElement;
    let dragging = false,
      previous = { x: 0, y: 0 };
    const active = () =>
      document.activeElement === canvas.closest(".scene-viewport");
    const down = (e: KeyboardEvent) => {
      if (
        disabled ||
        !active() ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        inputOwnsKeyboard(e.target)
      )
        return;
      if (
        [
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "ShiftLeft",
          "ShiftRight",
        ].includes(e.code)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat && !keys.current.has(e.code)) return;
        keys.current.add(e.code);
        invalidate();
      }
    };
    const up = (e: KeyboardEvent) => {
        if (keys.current.delete(e.code)) publish();
      },
      blur = () => {
        if (keys.current.size || dragging) publish();
        keys.current.clear();
        velocity.current.set(0, 0, 0);
        dragging = false;
      };
    const press = (e: PointerEvent) => {
      if (
        disabled ||
        ![0, 2].includes(e.button) ||
        document.pointerLockElement === canvas
      )
        return;
      dragging = true;
      previous = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (document.pointerLockElement === canvas) return;
      if (!dragging) return;
      if (!gesture.move(e) || !gesture.claim("walk")) return;
      look.current.y -= (e.clientX - previous.x) * 0.003 * sensitivity;
      look.current.x = Math.max(
        -1.45,
        Math.min(
          1.45,
          look.current.x - (e.clientY - previous.y) * 0.003 * sensitivity,
        ),
      );
      previous = { x: e.clientX, y: e.clientY };
      camera.quaternion.setFromEuler(look.current);
      invalidate();
    };
    const lockedMove = (e: MouseEvent) => {
      if (disabled || document.pointerLockElement !== canvas) return;
      look.current.y -= e.movementX * 0.002 * sensitivity;
      look.current.x = Math.max(
        -1.45,
        Math.min(1.45, look.current.x - e.movementY * 0.002 * sensitivity),
      );
      camera.quaternion.setFromEuler(look.current);
      invalidate();
    };
    const lockChanged = () => {
      blur();
      canvas
        .closest<HTMLElement>(".scene-viewport")
        ?.focus({ preventScroll: true });
    };
    const release = () => {
      if (dragging) publish();
      dragging = false;
    };
    const focusChanged = () => {
      if (!active()) blur();
    };
    const visibilityChanged = () => {
      if (document.hidden) blur();
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    document.addEventListener("mousemove", lockedMove);
    document.addEventListener("pointerlockchange", lockChanged);
    document.addEventListener("focusin", focusChanged);
    document.addEventListener("visibilitychange", visibilityChanged);
    canvas.addEventListener("pointerdown", press);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("lostpointercapture", release);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("mousemove", lockedMove);
      document.removeEventListener("pointerlockchange", lockChanged);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      document.removeEventListener("focusin", focusChanged);
      document.removeEventListener("visibilitychange", visibilityChanged);
      canvas.removeEventListener("pointerdown", press);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", release);
      canvas.removeEventListener("pointercancel", release);
      canvas.removeEventListener("lostpointercapture", release);
      keys.current.clear();
    };
  }, [camera, gl, invalidate, gesture, sensitivity, disabled, publish]);
  useFrame((_, delta) => {
    if (!initialized.current || disabled) return;
    const glide = walkGlide.current;
    if (glide && camera instanceof PerspectiveCamera) {
      if (keys.current.size > 0 || pad.current?.moveX || pad.current?.moveY) {
        walkGlide.current = null;
      } else {
        const elapsed = Math.min(
          1,
          (performance.now() - glide.start) /
            glideDuration(glide.fromPos.distanceTo(glide.toPos)),
        );
        const eased = easeInOut(elapsed);
        camera.position.lerpVectors(glide.fromPos, glide.toPos, eased);
        camera.quaternion.slerpQuaternions(
          glide.fromQuat,
          glide.toQuat,
          eased,
        );
        camera.fov = glide.fromFov + (glide.toFov - glide.fromFov) * eased;
        camera.updateProjectionMatrix();
        look.current.setFromQuaternion(camera.quaternion, "YXZ");
        baseY.current = camera.position.y - height;
        if (elapsed === 1) {
          baseY.current = glide.targetFloor;
          walkGlide.current = null;
          publish();
        } else {
          invalidate();
          return;
        }
      }
    }
    camera.position.y = baseY.current + height;
    const p = pad.current;
    if (p?.lookX || p?.lookY) {
      look.current.y -= (p.lookX ?? 0) * Math.min(delta, 0.05) * 1.65;
      look.current.x = Math.max(
        -1.45,
        Math.min(
          1.45,
          look.current.x - (p.lookY ?? 0) * Math.min(delta, 0.05) * 1.35,
        ),
      );
      camera.quaternion.setFromEuler(look.current);
    }
    const k = keys.current,
      z =
        (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) -
        (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) +
        (p?.moveY ?? 0),
      x =
        (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) -
        (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0) +
        (p?.moveX ?? 0);
    if (x || z) {
      const direction = new Vector3(x, 0, z)
          .clampLength(0, 1)
          .applyAxisAngle(new Vector3(0, 1, 0), look.current.y),
        distance =
          Math.min(delta, 0.05) *
          speed *
          (p?.speed ?? 1) *
          (k.has("ShiftLeft") || k.has("ShiftRight") ? 1.7 : 1);
      velocity.current.lerp(
        direction,
        1 - Math.exp(-18 * Math.min(delta, 0.05)),
      );
      if (built) {
        const next = walkStep(
          built.group,
          camera.position,
          velocity.current.clone().multiplyScalar(distance),
          baseY.current,
          height,
        );
        const advanced = camera.position.distanceTo(next);
        stride.current += advanced;
        walked.current += advanced;
        camera.position.copy(next);
        baseY.current = next.y - height;
        if (stride.current > 0.65) {
          stride.current = 0;
          const ray = footRay.current;
          ray.set(camera.position, new Vector3(0, -1, 0));
          ray.far = height + 0.2;
          const hit = ray
            .intersectObject(built.group, true)
            .find((h) => h.object.visible && h.object instanceof Mesh);
          const material =
            hit?.object instanceof Mesh
              ? Array.isArray(hit.object.material)
                ? hit.object.material[0]
                : hit.object.material
              : undefined;
          playSound("step", material?.userData.atelierSurface);
        }
      }
      invalidate();
    } else velocity.current.set(0, 0, 0);
    if (organic && (x || z))
      camera.position.y += Math.sin((walked.current * Math.PI) / 0.325) * 0.012;
    if (
      onCamera &&
      camera instanceof PerspectiveCamera &&
      performance.now() - last.current > 100
    ) {
      publish();
    }
  });
  return null;
}
