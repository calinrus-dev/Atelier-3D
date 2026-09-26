import { t as uiText } from "../i18n";
import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { TransformControls } from "@react-three/drei";
import type { TransformControls as TransformImpl } from "three-stdlib";
import {
  BoxHelper,
  Color,
  Object3D,
  Matrix4,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  Quaternion,
} from "three";
import { TransformSession, selectionCenter } from "../scene-core/transform";
import { selectionRoots, transformLocked } from "../document/selection";
import { furnitureSelection, containingRoom } from "../document/organization";
import type { Project } from "../document";
import type { BuiltScene } from "./Viewport";
import type { GestureSession, NavigationSettings } from "./interaction";
import { pickSceneNode } from "./picking";
import { nearestSceneFeature } from "../scene-core/snapping";

export function SelectionControls(props: {
  built: BuiltScene;
  document: Project;
  ids: readonly string[];
  mode: "select" | "translate" | "rotate" | "scale";
  gesture: GestureSession;
  settings: NavigationSettings;
  navigationMode: "select" | "orbit" | "pan";
  disabled?: boolean;
  snap?: boolean;
  proportions?: boolean;
  onCommit: (matrices: Record<string, number[]>) => void;
  onInteraction?: (active: boolean) => void;
  onError?: (message: string) => void;
  onHint?: (message: string) => void;
  onValidate?: (matrices: Record<string, number[]>) => void;
}) {
  const { built, document: doc, ids, mode, snap, proportions } = props;
  const { scene, invalidate, controls, camera, gl } = useThree();
  const latest = useRef(props);
  latest.current = props;
  const objects = useMemo(
    () =>
      selectionRoots(doc.nodes, ids)
        .map((n) => built.map.get(n.id))
        .filter((o): o is Object3D => !!o),
    [built, doc.nodes, ids],
  );
  const locked = ids.some((id) => transformLocked(doc.nodes, id));
  const pivot = useMemo(() => {
    const o = new Object3D();
    o.position.copy(selectionCenter(objects));
    o.updateMatrix();
    return o;
  }, [objects]);
  const gizmo = useRef<TransformImpl>(null);
  const session = useRef<TransformSession | null>(null);
  const initialPivot = useRef(new Matrix4()),
    lastValid = useRef(new Matrix4());
  const blocked = useRef("");
  const helpers = useRef<BoxHelper[]>([]);
  const body = useRef<null | {
    id: number;
    plane: Plane;
    previous: Vector3;
    delta: Vector3;
    active: boolean;
  }>(null);
  const precision = useRef(false);
  const refresh = () => {
    helpers.current.forEach((h) => {
      h.material.color.set(blocked.current ? "#dc875b" : "#79b49b");
      h.update();
    });
    invalidate();
  };
  const resetPivot = () => {
    pivot.position.copy(selectionCenter(objects));
    pivot.quaternion.identity();
    pivot.scale.setScalar(1);
    pivot.updateMatrix();
    refresh();
  };
  const begin = () => {
    if (!latest.current.gesture.claim("transform")) return false;
    pivot.updateMatrix();
    initialPivot.current.copy(pivot.matrix);
    lastValid.current.copy(pivot.matrix);
    session.current = new TransformSession(objects, pivot.matrix);
    blocked.current = "";
    if (controls && "enabled" in controls) controls.enabled = false;
    latest.current.onInteraction?.(true);
    return true;
  };
  const preview = (desired: Matrix4) => {
    const transaction = session.current;
    if (!transaction) return;
    const accept = (m: Matrix4) => {
      transaction.preview(m);
      try {
        latest.current.onValidate?.(transaction.result());
        return true;
      } catch (error) {
        blocked.current = String(error).replace(/^Error: /, "");
        return false;
      }
    };
    blocked.current = "";
    if (accept(desired)) lastValid.current.copy(desired);
    else {
      // Sweep to contact instead of jumping back by an entire pointer sample.
      const a = new Vector3(),
        b = new Vector3(),
        qa = new Quaternion(),
        qb = new Quaternion(),
        sa = new Vector3(),
        sb = new Vector3();
      lastValid.current.decompose(a, qa, sa);
      desired.decompose(b, qb, sb);
      const reason = blocked.current;
      let low = 0,
        high = 1;
      for (let i = 0; i < 9; i++) {
        const t = (low + high) / 2;
        const m = new Matrix4().compose(
          a.clone().lerp(b, t),
          qa.clone().slerp(qb, t),
          sa.clone().lerp(sb, t),
        );
        if (accept(m)) {
          low = t;
          lastValid.current.copy(m);
        } else high = t;
      }
      if (mode === "translate") {
        // Slide in the room's basis, including rotated rooms.
        const room = containingRoom(doc.nodes, ids[0]),
          basis = room && built.map.get(room.id)?.matrixWorld;
        for (const axis of [
          new Vector3(1, 0, 0),
          new Vector3(0, 0, 1),
          new Vector3(0, 1, 0),
        ]) {
          if (basis) axis.transformDirection(basis);
          const trial = lastValid.current.clone();
          const position = new Vector3().setFromMatrixPosition(trial),
            remaining = new Vector3()
              .setFromMatrixPosition(desired)
              .sub(position);
          trial.setPosition(
            position.addScaledVector(axis, remaining.dot(axis)),
          );
          if (accept(trial)) lastValid.current.copy(trial);
        }
      }
      blocked.current = reason;
      transaction.preview(lastValid.current);
    }
    lastValid.current.decompose(pivot.position, pivot.quaternion, pivot.scale);
    pivot.updateMatrix();
    const delta = pivot.position
      .clone()
      .sub(new Vector3().setFromMatrixPosition(initialPivot.current));
    latest.current.onHint?.(
      blocked.current ||
        (mode === "rotate"
          ? uiText("Giro {0}° · Esc cancela", [((pivot.rotation.y * 180) / Math.PI).toFixed(1)])
          : uiText("Desplazamiento {0} m · Mayús precisión · Esc cancela", [delta.length().toFixed(2)])),
    );
    refresh();
  };
  const finish = (cancel = false) => {
    const transaction = session.current;
    session.current = null;
    if (transaction) {
      try {
        if (cancel) transaction.restore();
        else latest.current.onCommit(transaction.result());
      } catch (error) {
        transaction.restore();
        latest.current.onError?.(String(error));
      }
      latest.current.onInteraction?.(false);
    }
    if (cancel) latest.current.gesture.cancel();
    if (controls && "enabled" in controls) controls.enabled = true;
    const pointer = body.current?.id;
    body.current = null;
    if (pointer !== undefined && gl.domElement.hasPointerCapture(pointer))
      gl.domElement.releasePointerCapture(pointer);
    if (gizmo.current && cancel) Reflect.set(gizmo.current, "dragging", false);
    blocked.current = "";
    latest.current.onHint?.("");
    resetPivot();
  };
  const actions = useRef({ begin, preview, finish });
  actions.current = { begin, preview, finish };
  useEffect(() => {
    if (props.disabled && (session.current || body.current))
      actions.current.finish(true);
  }, [props.disabled]);
  useEffect(() => {
    scene.add(pivot);
    helpers.current = objects.map((o) => {
      const h = new BoxHelper(o, new Color("#79b49b"));
      h.material.depthTest = false;
      h.renderOrder = 900;
      scene.add(h);
      return h;
    });
    invalidate();
    return () => {
      if (session.current) {
        session.current.restore();
        session.current = null;
        latest.current.onInteraction?.(false);
      }
      if (controls && "enabled" in controls) controls.enabled = true;
      scene.remove(pivot);
      helpers.current.forEach((h) => {
        scene.remove(h);
        h.geometry.dispose();
        h.material.dispose();
      });
      helpers.current = [];
    };
  }, [scene, pivot, objects, invalidate, controls]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      precision.current = e.shiftKey;
      gizmo.current?.setRotationSnap(
        e.shiftKey ? 0 : latest.current.snap ? Math.PI / 12 : 0,
      );
      gizmo.current?.setTranslationSnap(
        e.shiftKey
          ? 0
          : latest.current.snap
            ? latest.current.settings.snapStep
            : 0,
      );
      if (e.key === "Escape" && (session.current || body.current)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        actions.current.finish(true);
      }
    };
    const blur = () => {
      precision.current = false;
      if (session.current || body.current) actions.current.finish(true);
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
      window.removeEventListener("blur", blur);
    };
  }, []);
  useEffect(() => {
    const canvas = gl.domElement,
      ray = new Raycaster();
    const cast = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          1 - ((e.clientY - rect.top) / rect.height) * 2,
        ),
        camera,
      );
    };
    const down = (e: PointerEvent) => {
      const p = latest.current;
      if (
        p.disabled ||
        locked ||
        p.mode !== "translate" ||
        p.navigationMode !== "select" ||
        e.button !== 0 ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        (gizmo.current && Reflect.get(gizmo.current, "axis")) ||
        p.gesture.owner !== "pending"
      )
        return;
      cast(e);
      const hits = ray.intersectObject(built.group, true);
      const picked = furnitureSelection(
        doc.nodes,
        pickSceneNode(hits, camera.position, doc, built.map),
      );
      if (
        !picked ||
        !ids.includes(picked) ||
        doc.nodes.find((n) => n.id === picked)?.roomConfig
      )
        return;
      const hit = hits.find((h) => {
        let o: Object3D | null = h.object;
        while (o) {
          if (o.userData.atelierId === picked) return true;
          o = o.parent;
        }
        return false;
      });
      if (!hit) return;
      const normal = new Vector3(0, 1, 0),
        node = doc.nodes.find((n) => n.id === picked);
      if (node?.support === "wall")
        normal
          .set(0, 0, 1)
          .transformDirection(built.map.get(picked)!.matrixWorld);
      body.current = {
        id: e.pointerId,
        plane: new Plane().setFromNormalAndCoplanarPoint(normal, hit.point),
        previous: hit.point.clone(),
        delta: new Vector3(),
        active: false,
      };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const drag = body.current;
      if (!drag || drag.id !== e.pointerId) return;
      if (!latest.current.gesture.move(e)) return;
      if (!drag.active) {
        if (!actions.current.begin()) {
          body.current = null;
          return;
        }
        drag.active = true;
      }
      cast(e);
      const point = ray.ray.intersectPlane(drag.plane, new Vector3());
      if (!point) return;
      drag.delta.add(
        point
          .clone()
          .sub(drag.previous)
          .multiplyScalar(e.shiftKey ? 0.2 : 1),
      );
      drag.previous.copy(point);
      const delta = drag.delta.clone(),
        p = latest.current;
      if (p.snap && !e.shiftKey)
        for (const axis of [0, 1, 2])
          delta.setComponent(
            axis,
            Math.round(delta.getComponent(axis) / p.settings.snapStep) *
              p.settings.snapStep,
          );
      const magnetic =
        p.snap && !e.shiftKey
          ? nearestSceneFeature(
              built.group,
              point,
              new Set(objects),
              Math.min(0.08, p.settings.snapStep),
            )
          : null;
      if (magnetic) delta.add(magnetic.point.clone().sub(point));
      actions.current.preview(
        new Matrix4()
          .makeTranslation(...delta.toArray())
          .multiply(initialPivot.current),
      );
      e.preventDefault();
      if (magnetic && !blocked.current)
        latest.current.onHint?.(
          uiText("Imán · {0} · Mayús desactiva el ajuste", [magnetic.kind]),
        );
      e.stopImmediatePropagation();
    };
    const up = (e: PointerEvent) => {
      if (body.current?.id === e.pointerId) actions.current.finish();
    };
    const cancel = () => {
      if (body.current) actions.current.finish(true);
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move, true);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", cancel);
    canvas.addEventListener("lostpointercapture", cancel);
    return () => {
      cancel();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("lostpointercapture", cancel);
    };
  }, [camera, gl, built, doc.nodes, ids, locked]);
  if (!objects.length || locked || mode === "select") return null;
  const advanced = props.settings.advancedAxes;
  return (
    <TransformControls
      ref={gizmo}
      object={pivot}
      mode={mode}
      space="world"
      size={0.85}
      enabled={!props.disabled}
      showX={advanced || mode === "scale"}
      showY
      showZ={advanced || mode === "scale"}
      translationSnap={snap ? props.settings.snapStep : null}
      rotationSnap={snap ? Math.PI / 12 : null}
      onMouseDown={() => {
        actions.current.begin();
      }}
      onObjectChange={() => {
        if (!session.current) return;
        if (mode === "scale") {
          if (proportions !== false) {
            const factor = [pivot.scale.x, pivot.scale.y, pivot.scale.z].sort(
              (a, b) => Math.abs(b - 1) - Math.abs(a - 1),
            )[0];
            pivot.scale.setScalar(Math.max(0.001, Math.min(100, factor)));
          } else pivot.scale.clampScalar(0.001, 100);
        }
        pivot.updateMatrix();
        const desired = pivot.matrix.clone();
        if (precision.current && mode === "translate") {
          const a = new Vector3().setFromMatrixPosition(initialPivot.current),
            b = pivot.position.clone();
          desired.setPosition(a.lerp(b, 0.2));
        }
        actions.current.preview(desired);
      }}
      onMouseUp={() => actions.current.finish()}
    />
  );
}
