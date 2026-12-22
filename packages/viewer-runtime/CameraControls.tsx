import { t as uiText } from "../i18n";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Box3,
  OrthographicCamera,
  PerspectiveCamera,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import { OrbitControls } from "three-stdlib";
import type { CameraState } from "../document";
import { extractWorld } from "../scene-core";
import { fitCamera } from "./render";
import {
  cameraState,
  cursorOnTargetPlane,
  easeInOut,
  glideDuration,
  panCamera,
  turnCamera,
  wheelZoom,
  zoomAt,
  type CameraNavigation,
} from "./navigation";
import {
  inputOwnsKeyboard,
  type GestureSession,
  type NavigationSettings,
} from "./interaction";
import type { BuiltScene, ViewMode } from "./Viewport";
import { CameraKeys, isCameraArrow } from "./keyboard";

export function CameraControls(props: {
  built: BuiltScene | null;
  cameraState: CameraState;
  view: ViewMode;
  setView?: (view: ViewMode) => void;
  selection: readonly string[];
  gesture: GestureSession;
  settings: NavigationSettings;
  mouseMode: "select" | "orbit" | "pan";
  editTool?: string;
  disabled?: boolean;
  /** False for a view that mirrors another one and must not lag behind it. */
  glide?: boolean;
  onReady?: (api: CameraNavigation | null) => void;
  onCamera?: (camera: CameraState) => void;
  onHint: (text: string) => void;
}) {
  const { camera, gl, size, set, get, invalidate } = useThree();
  const perspective = useRef(camera as PerspectiveCamera);
  const ortho = useMemo(
    () => new OrthographicCamera(-5, 5, 5, -5, 0.005, 10000),
    [],
  );
  const target = useRef(new Vector3(...props.cameraState.target));
  const controls = useMemo(() => {
    // No native listeners: Atelier arbitrates input before changing the camera.
    const c = new OrbitControls(camera);
    c.target.copy(target.current);
    c.enableDamping = false;
    c.minDistance = 0.015;
    c.maxDistance = 10000;
    c.maxPolarAngle = Math.PI - 0.01;
    return c;
  }, [camera]);
  const latest = useRef(props);
  latest.current = props;
  const reduced = useRef(
    matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const zoom = useRef({ amount: 0, anchor: new Vector3() });
  const transition = useRef<null | {
    start: number;
    duration?: number;
    from: Vector3;
    to: Vector3;
    fromTarget: Vector3;
    toTarget: Vector3;
    fromFov?: number;
    toFov?: number;
  }>(null);
  const priorView = useRef<ViewMode>("scene");
  const editPose = useRef<CameraState | null>(null);
  const lastApplied = useRef<CameraState | null>(null);
  const productKey = useRef("");
  const keyboard = useRef(new CameraKeys());
  const keyboardTime = useRef(0);
  const keyboardStep = useRef<(seconds: number) => void>(() => {});

  useEffect(() => {
    const previous = get().controls;
    set({ controls });
    const change = () => {
      target.current.copy(controls.target);
      if (latest.current.view !== "walk" && !latest.current.disabled) {
        if (
          camera instanceof PerspectiveCamera ||
          camera instanceof OrthographicCamera
        )
          latest.current.onCamera?.(
            cameraState(camera, controls.target, perspective.current.fov),
          );
      }
      invalidate();
    };
    controls.addEventListener("change", change);
    return () => {
      controls.removeEventListener("change", change);
      controls.dispose();
      if (get().controls === controls) set({ controls: previous });
    };
  }, [controls, camera, get, set, invalidate]);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      reduced.current = media.matches;
      if (media.matches) {
        zoom.current.amount = 0;
        transition.current = null;
      }
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useLayoutEffect(() => {
    const old = priorView.current,
      next = props.view;
    if (old === next) return;
    zoom.current.amount = 0;
    transition.current = null;
    // A camera requested together with the mode starts from where the visitor
    // stands; only a plain exit goes back to the framing before the walk.
    const requested = latest.current.cameraState !== lastApplied.current;
    if (old === "walk" && next !== "plan" && requested) {
      const ahead = perspective.current.getWorldDirection(new Vector3());
      target.current
        .copy(perspective.current.position)
        .addScaledVector(
          ahead,
          perspective.current.position.distanceTo(
            new Vector3(...latest.current.cameraState.target),
          ),
        );
      controls.target.copy(target.current);
    } else if (old === "walk" && editPose.current) {
      perspective.current.position.set(...editPose.current.position);
      perspective.current.fov = editPose.current.fov;
      perspective.current.updateProjectionMatrix();
      target.current.set(...editPose.current.target);
      controls.target.copy(target.current);
      perspective.current.lookAt(target.current);
    }
    if (old === "plan") {
      const distance =
        (ortho.top - ortho.bottom) /
        ortho.zoom /
        (2 * Math.tan((perspective.current.fov * Math.PI) / 360));
      const direction = perspective.current.position
        .clone()
        .sub(target.current)
        .normalize();
      if (!direction.lengthSq()) direction.set(1, 1, 1).normalize();
      perspective.current.position
        .copy(target.current)
        .addScaledVector(direction, distance);
      perspective.current.lookAt(target.current);
    }
    if (next === "walk")
      editPose.current = {
        position: perspective.current.position.toArray(),
        target: target.current.toArray(),
        fov: perspective.current.fov,
      };
    if (next === "plan") {
      const distance = perspective.current.position.distanceTo(target.current);
      const half = Math.max(
        0.1,
        distance * Math.tan((perspective.current.fov * Math.PI) / 360),
      );
      ortho.top = half;
      ortho.bottom = -half;
      ortho.left = (-half * size.width) / size.height;
      ortho.right = -ortho.left;
      ortho.zoom = 1;
      ortho.position
        .copy(target.current)
        .add(new Vector3(0, Math.max(10, distance), 0));
      ortho.up.set(0, 0, -1);
      ortho.lookAt(target.current);
      ortho.updateProjectionMatrix();
      set({ camera: ortho });
    } else {
      set({ camera: perspective.current });
    }
    priorView.current = next;
    controls.target.copy(target.current);
    if (next !== "walk") {
      controls.update();
      latest.current.onCamera?.(
        cameraState(
          next === "plan" ? ortho : perspective.current,
          target.current,
          perspective.current.fov,
        ),
      );
    }
    invalidate();
  }, [props.view, controls, ortho, set, size.width, size.height, invalidate]);
  useLayoutEffect(() => {
    gl.domElement.dataset.projection =
      camera instanceof OrthographicCamera ? "orthographic" : "perspective";
    if (camera instanceof OrthographicCamera) {
      camera.left = (-camera.top * size.width) / size.height;
      camera.right = -camera.left;
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [camera, size.width, size.height, invalidate]);
  useEffect(() => {
    if (props.cameraState === lastApplied.current) return;
    if (props.view === "walk") {
      // Walking already took this one; leaving must not replay it in orbit.
      lastApplied.current = props.cameraState;
      return;
    }
    if (
      props.cameraState.projection === "orthographic" &&
      props.view === "plan" &&
      !(camera instanceof OrthographicCamera)
    )
      return;
    const hadApplied = lastApplied.current !== null;
    lastApplied.current = props.cameraState;
    const c = props.cameraState;
    zoom.current.amount = 0;
    const targetVec = new Vector3(...c.target);
    const posVec = new Vector3(...c.position);
    if (
      hadApplied &&
      !(camera instanceof OrthographicCamera) &&
      !reduced.current &&
      latest.current.glide !== false &&
      latest.current.settings.smoothZoom !== false &&
      (camera.position.distanceTo(posVec) > 0.05 ||
        controls.target.distanceTo(targetVec) > 0.05)
    ) {
      transition.current = {
        start: performance.now(),
        duration: glideDuration(camera.position.distanceTo(posVec)),
        from: camera.position.clone(),
        to: posVec,
        fromTarget: controls.target.clone(),
        toTarget: targetVec,
        fromFov: perspective.current.fov,
        toFov: c.fov,
      };
      invalidate();
      return;
    }
    controls.target.copy(targetVec);
    target.current.copy(controls.target);
    transition.current = null;
    if (camera instanceof OrthographicCamera) {
      const distance = posVec.distanceTo(controls.target);
      camera.zoom = 1;
      camera.top =
        c.projection === "orthographic" && c.verticalSpan
          ? c.verticalSpan / 2
          : distance * Math.tan((c.fov * Math.PI) / 360);
      camera.bottom = -camera.top;
      camera.left = (-camera.top * size.width) / size.height;
      camera.right = -camera.left;
      camera.position
        .copy(controls.target)
        .add(new Vector3(0, Math.max(10, distance), 0));
      camera.updateProjectionMatrix();
    } else {
      camera.position.copy(posVec);
      perspective.current.fov = c.fov;
      perspective.current.updateProjectionMatrix();
    }
    camera.lookAt(controls.target);
    controls.update();
    invalidate();
  }, [
    props.cameraState,
    props.view,
    camera,
    controls,
    size.width,
    size.height,
    invalidate,
  ]);

  useEffect(() => {
    if (!(
      camera instanceof PerspectiveCamera ||
      camera instanceof OrthographicCamera
    ))
      return;
    const canvas = gl.domElement;
    let drag: null | {
      id: number;
      kind: "orbit" | "pan";
      x: number;
      y: number;
      deferred?: boolean;
    } = null;
    let space = false;
    const touches = new Map<number, Vector2>();
    let touchPose: { center: Vector2; distance: number } | null = null;
    const measureTouches = () => {
      const [a, b] = [...touches.values()];
      return a && b
        ? {
            center: a.clone().add(b).multiplyScalar(0.5),
            distance: a.distanceTo(b),
          }
        : null;
    };
    const stop = () => {
      transition.current = null;
      zoom.current.amount = 0;
    };
    const emit = () => {
      controls.update();
      latest.current.onCamera?.(
        cameraState(camera, controls.target, perspective.current.fov),
      );
      invalidate();
    };
    const frame = (ids?: readonly string[], animate = true) => {
      const b = latest.current.built;
      if (!b || latest.current.view === "walk") return;
      stop();
      const group = ids?.length ? extractWorld(b.group, new Set(ids)) : b.group;
      const fitted = fitCamera(group, canvas.clientWidth / canvas.clientHeight);
      const toTarget = new Vector3(...fitted.target);
      if (camera instanceof OrthographicCamera) {
        const bounds = new Box3().setFromObject(group),
          extent = bounds.getSize(new Vector3());
        camera.zoom = 1;
        camera.top =
          Math.max(
            extent.z,
            (extent.x * canvas.clientHeight) / canvas.clientWidth,
            0.2,
          ) * 0.6;
        camera.bottom = -camera.top;
        camera.left = (-camera.top * canvas.clientWidth) / canvas.clientHeight;
        camera.right = -camera.left;
        camera.position
          .copy(toTarget)
          .add(new Vector3(0, Math.max(10, extent.y * 2), 0));
        controls.target.copy(toTarget);
        camera.updateProjectionMatrix();
        emit();
      } else if (animate && !reduced.current) {
        transition.current = {
          start: performance.now(),
          from: camera.position.clone(),
          to: new Vector3(...fitted.position),
          fromTarget: controls.target.clone(),
          toTarget,
        };
        invalidate();
      } else {
        camera.position.set(...fitted.position);
        controls.target.copy(toTarget);
        emit();
      }
    };
    const api: CameraNavigation = {
      frame,
      fit: () => frame(),
      zoom: (amount) => {
        amount *= latest.current.settings.zoomSpeed;
        transition.current = null;
        zoom.current.anchor.copy(controls.target);
        if (reduced.current || !latest.current.settings.smoothZoom) {
          zoomAt(camera, controls.target, amount, zoom.current.anchor);
          emit();
        } else {
          zoom.current.amount += amount;
          invalidate();
        }
      },
      pan: (x, y) => {
        stop();
        panCamera(camera, controls, x, y, canvas.clientHeight);
        invalidate();
      },
      turn: (x, y) => {
        stop();
        if (camera instanceof OrthographicCamera) return;
        if (camera instanceof PerspectiveCamera)
          turnCamera(camera, controls.target, x, y);
        emit();
      },
      view: (direction) => {
        stop();
        if (direction === "top") {
          latest.current.setView?.("plan");
          return;
        }
        latest.current.setView?.("scene");
        requestAnimationFrame(() => {
          const c = get().controls as OrbitControls | undefined;
          if (!c) return;
          c.setAzimuthalAngle(direction === "perspective" ? Math.PI / 4 : 0);
          c.setPolarAngle(direction === "front" ? Math.PI / 2 : Math.PI / 3);
          c.update();
          invalidate();
        });
      },
    };
    const ownsKeyboard = () =>
      document.activeElement === canvas.closest(".scene-viewport");
    const clearKeys = () => {
      if (keyboard.current.active) latest.current.onHint("");
      keyboard.current.clear();
    };
    const keyboardHint = () =>
      latest.current.onHint(
        latest.current.view === "plan"
          ? uiText("Desplazando planta · suelta para detener · Esc cancela")
          : keyboard.current.shift
            ? uiText("Girando cámara · suelta para detener · Esc cancela")
            : uiText("Desplazando cámara · Mayús + flechas gira · Esc cancela"),
      );
    keyboardStep.current = (seconds) => {
      const { x, y } = keyboard.current.direction();
      const gain = latest.current.settings.sensitivity;
      if (keyboard.current.shift && !(camera instanceof OrthographicCamera)) {
        api.turn(x * seconds * gain * 1.1, -y * seconds * gain * 1.1);
      } else api.pan(-x * seconds * gain * 240, y * seconds * gain * 240);
    };
    props.onReady?.(api);
    const press = (e: PointerEvent) => {
      clearKeys();
      if (
        latest.current.disabled ||
        latest.current.view === "walk" ||
        !controls.enabled
      )
        return;
      const kind =
        e.button === 1
          ? e.shiftKey
            ? "pan"
            : "orbit"
          : e.button === 0
            ? space
              ? "pan"
              : e.altKey
                ? "orbit"
                : latest.current.mouseMode !== "select"
                  ? latest.current.mouseMode
                  : null
            : e.button === 2 && latest.current.settings.rightDrag !== "menu"
              ? e.shiftKey
                ? "pan"
                : latest.current.settings.rightDrag
              : null;
      stop();
      if (e.pointerType === "touch") {
        touches.set(e.pointerId, new Vector2(e.clientX, e.clientY));
        touchPose = measureTouches();
        if (touchPose) {
          latest.current.gesture.claim("pan");
          canvas.setPointerCapture(e.pointerId);
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        return;
      }
      if (!kind) return;
      if (e.button === 2) {
        // Keep a stationary right click available to the object menu.
        drag = {
          id: e.pointerId,
          kind,
          x: e.clientX,
          y: e.clientY,
          deferred: true,
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      if (!latest.current.gesture.claim(kind)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, kind, x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (latest.current.disabled) {
        blur();
        return;
      }
      if (touches.has(e.pointerId)) {
        const previous = touches.get(e.pointerId)!.clone();
        touches.set(e.pointerId, new Vector2(e.clientX, e.clientY));
        const next = measureTouches();
        if (next && touchPose) {
          const anchor = cursorOnTargetPlane(
            camera,
            controls.target,
            touchPose.center.x,
            touchPose.center.y,
            canvas.getBoundingClientRect(),
          );
          api.pan(
            next.center.x - touchPose.center.x,
            next.center.y - touchPose.center.y,
          );
          if (next.distance > 2 && touchPose.distance > 2)
            zoomAt(
              camera,
              controls.target,
              Math.log(next.distance / touchPose.distance),
              anchor,
            );
          emit();
          touchPose = next;
        } else if (
          !latest.current.editTool ||
          latest.current.editTool === "select"
        ) {
          if (
            !latest.current.gesture.move(e) ||
            !latest.current.gesture.claim("orbit")
          )
            return;
          const gain = latest.current.settings.sensitivity;
          if (camera instanceof OrthographicCamera)
            api.pan(e.clientX - previous.x, e.clientY - previous.y);
          else
            api.turn(
              (-(e.clientX - previous.x) * gain * Math.PI * 2) /
                canvas.clientHeight,
              (-(e.clientY - previous.y) * gain * Math.PI * 2) /
                canvas.clientHeight,
            );
        } else return;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.deferred) {
        if (!latest.current.gesture.move(e)) return;
        if (!latest.current.gesture.claim(drag.kind)) return;
        drag.deferred = false;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!latest.current.gesture.move(e)) return;
      const gain = latest.current.settings.sensitivity;
      const x = (e.clientX - drag.x) * gain,
        y = (e.clientY - drag.y) * gain;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.kind === "pan" || camera instanceof OrthographicCamera)
        api.pan(x, y);
      else
        api.turn(
          (-x / Math.max(canvas.clientHeight, 200)) * Math.PI,
          (-y / Math.max(canvas.clientHeight, 200)) * Math.PI,
        );
      latest.current.onHint(
        drag.kind === "pan"
          ? uiText("Desplazando vista")
          : uiText("Girando vista"),
      );
    };
    const release = (e?: PointerEvent) => {
      if (e && touches.has(e.pointerId)) {
        if (touches.size > 1) latest.current.gesture.cancel();
        touches.delete(e.pointerId);
        touchPose = measureTouches();
      }
      if (e && drag && e.pointerId !== drag.id) return;
      if (drag && canvas.hasPointerCapture(drag.id))
        canvas.releasePointerCapture(drag.id);
      drag = null;
      latest.current.onHint("");
    };
    const blur = () => {
      clearKeys();
      touches.clear();
      touchPose = null;
      if (drag) latest.current.gesture.cancel();
      release();
      space = false;
      stop();
    };
    const keydown = (e: KeyboardEvent) => {
      if (
        latest.current.disabled ||
        latest.current.view === "walk" ||
        !controls.enabled ||
        inputOwnsKeyboard(e.target) ||
        !ownsKeyboard()
      )
        return;
      if (e.altKey || e.ctrlKey || e.metaKey) {
        clearKeys();
        return;
      }
      keyboard.current.shift = e.shiftKey;
      if (keyboard.current.active && e.key === "Shift") keyboardHint();
      if (isCameraArrow(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat && !keyboard.current.active) return;
        if (keyboard.current.press(e.key, e.shiftKey)) {
          stop();
          keyboardTime.current = performance.now();
          keyboardStep.current(1 / 30);
        }
        keyboardHint();
        invalidate();
        return;
      }
      if (e.code === "Space") {
        space = true;
        e.preventDefault();
      }
      if (e.key === "Escape" && (drag || keyboard.current.active)) {
        clearKeys();
        latest.current.gesture.cancel();
        release();
        stop();
        e.preventDefault();
      }
    };
    const keyup = (e: KeyboardEvent) => {
      keyboard.current.release(e.key, e.shiftKey);
      if (isCameraArrow(e.key) && !keyboard.current.active)
        latest.current.onHint("");
      else if (keyboard.current.active && e.key === "Shift") keyboardHint();
      if (e.code === "Space") space = false;
    };
    const focusChanged = () => {
      if (!ownsKeyboard()) blur();
    };
    const visibilityChanged = () => {
      if (document.hidden) blur();
    };
    let lastWheel = 0,
      wheelX = 0,
      wheelY = 0;
    const wheel = (e: WheelEvent) => {
      if (
        latest.current.view === "walk" ||
        latest.current.disabled ||
        !controls.enabled ||
        (latest.current.gesture.owner === "transform" && e.buttons)
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      transition.current = null;
      const settings = latest.current.settings;
      if (!e.ctrlKey && (settings.device === "touchpad" || e.shiftKey)) {
        const unit =
          e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
        api.pan(
          (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) *
            unit *
            settings.sensitivity,
          (e.shiftKey ? 0 : e.deltaY) * unit * settings.sensitivity,
        );
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const anchor = cursorOnTargetPlane(
        camera,
        controls.target,
        e.clientX,
        e.clientY,
        rect,
      );
      // Use the visible surface depth when available; exterior shells are excluded by visibility.
      const ray = new Raycaster();
      ray.setFromCamera(
        new Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          1 - ((e.clientY - rect.top) / rect.height) * 2,
        ),
        camera,
      );
      const hit =
        latest.current.built &&
        ray.intersectObject(latest.current.built.group, true).find((h) => {
          let o: typeof h.object | null = h.object;
          while (o) {
            if (!o.visible) return false;
            o = o.parent;
          }
          return true;
        });
      const now = performance.now();
      if (
        now - lastWheel > 180 ||
        Math.hypot(e.clientX - wheelX, e.clientY - wheelY) > 32 ||
        !zoom.current.amount
      ) {
        zoom.current.anchor.copy(
          settings.zoomToCursor ? (hit ? hit.point : anchor) : controls.target,
        );
        wheelX = e.clientX;
        wheelY = e.clientY;
      }
      lastWheel = now;
      const amount =
        wheelZoom(e.deltaY, e.deltaMode, e.ctrlKey, canvas.clientHeight) *
        settings.zoomSpeed *
        (settings.invertZoom ? -1 : 1);
      if (reduced.current || !settings.smoothZoom) {
        zoomAt(camera, controls.target, amount, zoom.current.anchor);
        emit();
      } else {
        if (Math.sign(amount) !== Math.sign(zoom.current.amount))
          zoom.current.amount = 0;
        zoom.current.amount = Math.max(
          -0.75,
          Math.min(0.75, zoom.current.amount + amount),
        );
        invalidate();
      }
    };
    canvas.addEventListener("pointerdown", press, true);
    canvas.addEventListener("pointermove", move, true);
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", blur);
    canvas.addEventListener("lostpointercapture", release);
    canvas.addEventListener("wheel", wheel, { capture: true, passive: false });
    window.addEventListener("keydown", keydown, true);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
    document.addEventListener("focusin", focusChanged);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      blur();
      canvas.removeEventListener("pointerdown", press, true);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("pointerup", release);
      canvas.removeEventListener("pointercancel", blur);
      canvas.removeEventListener("lostpointercapture", release);
      canvas.removeEventListener("wheel", wheel, true);
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", blur);
      document.removeEventListener("focusin", focusChanged);
      document.removeEventListener("visibilitychange", visibilityChanged);
      keyboardStep.current = () => {};
      props.onReady?.(null);
    };
  }, [camera, controls, gl, get, invalidate, props.onReady, props.disabled]);
  useEffect(() => {
    const key = props.view === "product" ? props.selection.join(":") : "";
    if (key && key !== productKey.current && props.built) {
      const group = extractWorld(props.built.group, new Set(props.selection));
      const c = fitCamera(group, size.width / size.height);
      controls.target.set(...c.target);
      camera.position.set(...c.position);
      controls.update();
      invalidate();
    }
    productKey.current = key;
  }, [
    props.view,
    props.selection,
    props.built,
    camera,
    controls,
    size.width,
    size.height,
    invalidate,
  ]);
  useFrame((_, delta) => {
    if (keyboard.current.active) {
      if (
        props.disabled ||
        props.view === "walk" ||
        !controls.enabled ||
        document.activeElement !== gl.domElement.closest(".scene-viewport") ||
        document.hidden
      ) {
        keyboard.current.clear();
        props.onHint("");
      } else {
        const now = performance.now();
        keyboardStep.current(
          Math.min((now - keyboardTime.current) / 1000, 0.05),
        );
        keyboardTime.current = now;
        invalidate();
      }
    }
    if (
      props.view === "walk" ||
      props.disabled ||
      !(
        camera instanceof PerspectiveCamera ||
        camera instanceof OrthographicCamera
      )
    )
      return;
    const t = transition.current;
    if (t) {
      const duration = t.duration ?? 240;
      const elapsed = Math.min(1, (performance.now() - t.start) / duration);
      const eased = easeInOut(elapsed);
      camera.position.lerpVectors(t.from, t.to, eased);
      controls.target.lerpVectors(t.fromTarget, t.toTarget, eased);
      if (
        t.fromFov !== undefined &&
        t.toFov !== undefined &&
        camera instanceof PerspectiveCamera
      ) {
        camera.fov = t.fromFov + (t.toFov - t.fromFov) * eased;
        camera.updateProjectionMatrix();
      }
      controls.update();
      if (elapsed === 1) {
        transition.current = null;
        // Persist the final animation sample once the glide lands so the host
        // does not clear a pending cameraJump mid-transition.
        latest.current.onCamera?.(
          cameraState(camera, controls.target, perspective.current.fov),
        );
      } else {
        invalidate();
      }
    }
    if (Math.abs(zoom.current.amount) > 0.00001) {
      const step =
        zoom.current.amount * (1 - Math.exp(-22 * Math.min(delta, 0.1)));
      zoom.current.amount -= step;
      zoomAt(camera, controls.target, step, zoom.current.anchor);
      controls.update();
      latest.current.onCamera?.(
        cameraState(camera, controls.target, perspective.current.fov),
      );
      invalidate();
    }
  });
  return null;
}
