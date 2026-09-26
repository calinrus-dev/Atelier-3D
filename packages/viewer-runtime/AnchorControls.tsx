import { t as uiText } from "../i18n";
import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  Box3,
  Box3Helper,
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Matrix3,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import type { Project } from "../document";
import { descendants } from "../document";
import { selectionRoots, transformLocked } from "../document/selection";
import {
  anchorDelta,
  anchorTransforms,
  type Anchor,
} from "../scene-core/anchors";
import { surfaceSnap } from "../scene-core/snapping";
import { sectionContains } from "./precision";
import type { BuiltScene } from "./Viewport";
import type { GestureSession } from "./interaction";
export function AnchorControls(props: {
  built: BuiltScene;
  doc: Project;
  ids: readonly string[];
  align: boolean;
  gesture: GestureSession;
  onCommit: (m: Record<string, number[]>) => void;
  onValidate?: (m: Record<string, number[]>) => void;
  onHint?: (s: string) => void;
  onDone: () => void;
}) {
  const { scene, camera, gl, invalidate } = useThree(),
    latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    const { built, doc, ids } = props,
      roots = selectionRoots(doc.nodes, ids);
    if (roots.some((n) => transformLocked(doc.nodes, n.id))) {
      latest.current.onHint?.(
        uiText("Desbloquea la selección para ajustar por puntos."),
      );
      latest.current.onDone();
      return;
    }
    const selected = new Set(
        roots.flatMap((n) => [...descendants(doc.nodes, n.id)]),
      ),
      objects = roots.map((n) => built.map.get(n.id)!).filter(Boolean);
    if (!objects.length) {
      latest.current.onDone();
      return;
    }
    let source: Anchor | null = null,
      target: Anchor | null = null,
      valid = false;
    let pendingMove: PointerEvent | null = null,
      moveTimer: ReturnType<typeof setTimeout> | undefined;
    const helper = new Group();
    helper.userData.atelierRuntime = true;
    const sphere = new SphereGeometry(0.035, 12, 8),
      sourceMaterial = new MeshBasicMaterial({
        color: "#65caaa",
        depthTest: false,
      }),
      targetMaterial = new MeshBasicMaterial({
        color: "#f5c96c",
        depthTest: false,
      });
    const a = new Mesh(sphere, sourceMaterial),
      b = new Mesh(sphere, targetMaterial);
    a.visible = false;
    b.visible = false;
    a.renderOrder = b.renderOrder = 3000;
    helper.add(a, b);
    const lineGeometry = new BufferGeometry().setFromPoints([
        new Vector3(),
        new Vector3(),
      ]),
      lineMaterial = new LineBasicMaterial({
        color: "#f5c96c",
        depthTest: false,
      }),
      line = new Line(lineGeometry, lineMaterial);
    line.visible = false;
    line.renderOrder = 3000;
    helper.add(line);
    const boxes = objects.map((o) => new Box3().setFromObject(o)),
      ghosts = boxes.map((box) => new Box3Helper(box.clone(), "#65caaa"));
    ghosts.forEach((g) => {
      g.visible = false;
      g.renderOrder = 2999;
      (g.material as LineBasicMaterial).depthTest = false;
      helper.add(g);
    });
    scene.add(helper);
    const ray = new Raycaster(),
      pointer = new Vector2(),
      canvas = gl.domElement;
    const hit = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        (-(e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      ray.setFromCamera(pointer, camera);
      built.group.updateMatrixWorld(true);
      const found = ray.intersectObject(built.group, true).find((h) => {
        let o: typeof h.object | null = h.object,
          id: string | undefined;
        while (o) {
          if (
            !o.visible ||
            o.userData.atelierRuntime ||
            o.userData.referenceImage
          )
            return false;
          id ??= o.userData.atelierId;
          o = o.parent;
        }
        return (
          id &&
          !!h.face &&
          sectionContains(h.point, doc.lighting?.section) &&
          (source ? !selected.has(id) : selected.has(id))
        );
      });
      if (!found?.face) return null;
      const snap = surfaceSnap(found.object, found.point);
      return {
        point: snap?.point ?? found.point,
        normal: found.face.normal
          .clone()
          .applyNormalMatrix(
            new Matrix3().getNormalMatrix(found.object.matrixWorld),
          ),
        kind: snap?.kind ?? "cara",
      };
    };
    const preview = (e: MouseEvent) => {
      const found = hit(e);
      target = found;
      valid = false;
      b.visible = !!found;
      if (!found) {
        line.visible = false;
        ghosts.forEach((g) => (g.visible = false));
        invalidate();
        return;
      }
      b.position.copy(found.point);
      b.scale.setScalar(
        Math.max(0.5, camera.position.distanceTo(found.point) * 0.07),
      );
      if (source) {
        line.visible = true;
        const positions = lineGeometry.getAttribute("position");
        positions.setXYZ(0, ...source.point.toArray());
        positions.setXYZ(1, ...found.point.toArray());
        positions.needsUpdate = true;
        lineGeometry.computeBoundingSphere();
        try {
          latest.current.onValidate?.(
            anchorTransforms(objects, source, found, latest.current.align),
          );
          valid = true;
        } catch (error) {
          latest.current.onHint?.(String(error).replace(/^Error: /, ""));
        }
        const delta = anchorDelta(source, found, latest.current.align);
        ghosts.forEach((g, i) => {
          g.visible = true;
          g.box.copy(boxes[i]).applyMatrix4(delta);
          (g.material as LineBasicMaterial).color.set(
            valid ? "#65caaa" : "#e87967",
          );
        });
        if (valid)
          latest.current.onHint?.(
            uiText("Destino: {0}. Clic para colocar · Esc cancela.", [
              found.kind,
            ]),
          );
      } else
        latest.current.onHint?.(
          uiText(
            "Origen: {0}. Marca el punto de la pieza que quieres apoyar.",
            [found.kind],
          ),
        );
      invalidate();
    };
    const move = (e: PointerEvent) => {
      if (e.buttons) return;
      pendingMove = e;
      if (moveTimer) return;
      moveTimer = setTimeout(() => {
        moveTimer = undefined;
        if (pendingMove) preview(pendingMove);
        pendingMove = null;
      }, 24);
    };
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || !latest.current.gesture.canClick()) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      preview(e);
      if (!target) return;
      if (!source) {
        source = { point: target.point.clone(), normal: target.normal.clone() };
        a.position.copy(source.point);
        a.scale.copy(b.scale);
        a.visible = true;
        latest.current.onHint?.(
          uiText(
            "Origen fijado. Elige un punto de destino en otra superficie.",
          ),
        );
        invalidate();
        return;
      }
      if (valid)
        try {
          latest.current.onCommit(
            anchorTransforms(objects, source, target, latest.current.align),
          );
          latest.current.onDone();
        } catch (error) {
          latest.current.onHint?.(String(error));
        }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        latest.current.onDone();
      }
    };
    canvas.addEventListener("pointermove", move, true);
    canvas.addEventListener("click", click, true);
    window.addEventListener("keydown", key, true);
    latest.current.onHint?.(
      uiText(
        "Marca primero un punto de la pieza seleccionada. Después, el punto de destino.",
      ),
    );
    return () => {
      clearTimeout(moveTimer);
      canvas.removeEventListener("pointermove", move, true);
      canvas.removeEventListener("click", click, true);
      window.removeEventListener("keydown", key, true);
      helper.removeFromParent();
      sphere.dispose();
      sourceMaterial.dispose();
      targetMaterial.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      ghosts.forEach((g) => {
        g.geometry.dispose();
        (g.material as LineBasicMaterial).dispose();
      });
      invalidate();
    };
  }, [
    props.built,
    props.doc.nodes,
    props.ids.join("|"),
    camera,
    gl,
    scene,
    invalidate,
  ]);
  return null;
}
