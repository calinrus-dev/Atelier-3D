import type { CameraState, Project } from "../document";
import {
  XRVariantPanel,
  type LiveHistory,
  type XRSwapCandidate,
} from "./xr-panel";
import {
  livePartAt,
  liveTarget,
  type LiveEditAction,
  type LiveTarget,
} from "../scene-core/live-edit";
import { physicalVisible } from "../scene-core/spatial-index";
import type { CameraJump, SavedView } from "./PlanNavigator";
import { useEffect, useRef } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import {
  BackSide,
  Box3,
  CapsuleGeometry,
  Vector3,
  Quaternion,
  Group,
  Line,
  BufferGeometry,
  LineBasicMaterial,
  Mesh,
  PerspectiveCamera,
  RingGeometry,
  MeshBasicMaterial,
  DoubleSide,
  Euler,
  Raycaster,
  SphereGeometry,
  type Intersection,
  type Object3D,
} from "three";
import { walkStart, walkStep, xrAxes } from "./walking";
import type { BuiltScene } from "./Viewport";
import { diagnoseXR, type XRDiagnosis } from "./xr-capability";
import type { NavigationSettings } from "./interaction";
import { dampVelocity, teleportArc } from "./locomotion";
import { originForHead, standForView } from "./xr-view";
import { Carry, PieceOutline } from "./xr-carry";
export interface XRAction {
  supported: boolean;
  active: boolean;
  enter: () => Promise<void>;
  exit: () => Promise<void>;
  check: () => Promise<XRDiagnosis>;
  message?: string;
}
const TOUR_SECONDS = 7,
  FADE_OUT = 0.14,
  FADE_IN = 0.24;
const isController = (source: XRInputSource) =>
  source.gamepad?.mapping === "xr-standard";
const pulse = (
  source: XRInputSource | undefined,
  strength: number,
  ms: number,
) => {
  const actuator = source?.gamepad?.hapticActuators?.[0];
  if (typeof actuator?.pulse === "function")
    void actuator.pulse(strength, ms).catch(() => {});
};
const visibleHit = (hit: Intersection) => {
  for (let o: Object3D | null = hit.object; o; o = o.parent)
    if (!o.visible) return false;
  return true;
};
const ownerOf = (object?: Object3D) => {
  let current: Object3D | null | undefined = object;
  while (current && !current.userData.atelierId) current = current.parent;
  return current ?? undefined;
};
export function Immersive({
  built,
  document: doc,
  onVariant,
  onLiveEdit,
  history,
  message,
  swapCandidates,
  onJumpView,
  requested,
  onLeave,
  roomId,
  onReady,
  onActive,
  settings,
  onInteract,
}: {
  document: Project;
  onVariant?: (optionId: string, valueId: string) => void;
  /** Return false when the edit was refused, so a carried piece goes back. */
  onLiveEdit?: (action: LiveEditAction) => boolean | void;
  history?: LiveHistory;
  /** Why the last edit was refused, or what is still loading. */
  message?: string;
  swapCandidates?: (nodeId: string) => XRSwapCandidate[];
  /** Tells the page which camera the wearer is at. It must not switch the
   * page's own view mode: the session renders through that camera. */
  onJumpView?: (view: SavedView) => void;
  /** A camera chosen on the page while somebody else wears the headset. */
  requested?: CameraJump;
  /** Where the wearer was standing, to carry on from there on screen. */
  onLeave?: (camera: CameraState, floor: number) => void;
  built: BuiltScene | null;
  roomId?: string;
  onReady: (api: XRAction | null) => void;
  onActive: (active: boolean) => void;
  settings: NavigationSettings;
  /** Returns true when the press worked something (a door, a lamp). */
  onInteract?: (id: string) => boolean | void;
}) {
  const { gl, camera, scene, invalidate } = useThree();
  // The session outlives any change of these; it must never restart for them.
  const live = useRef({
    camera,
    built,
    doc,
    roomId,
    onVariant,
    onLiveEdit,
    history,
    swapCandidates,
    onJumpView,
    onLeave,
    onInteract,
  });
  live.current = {
    camera,
    built,
    doc,
    roomId,
    onVariant,
    onLiveEdit,
    history,
    swapCandidates,
    onJumpView,
    onLeave,
    onInteract,
  };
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
  const vignette = useRef<Mesh<RingGeometry, MeshBasicMaterial> | null>(null);
  const curtain = useRef<Mesh<SphereGeometry, MeshBasicMaterial> | null>(null);
  const variantPanel = useRef<XRVariantPanel | null>(null);
  const outline = useRef<PieceOutline | null>(null);
  const carry = useRef<{
    piece: Carry;
    /** Held by a button, or carried until the next press. */
    held: boolean;
    latched: boolean;
  } | null>(null);
  const transit = useRef<{
    time: number;
    view: Pick<SavedView, "camera" | "roomId">;
    done: boolean;
  } | null>(null);
  const tour = useRef<{ index: number; wait: number } | null>(null);
  /** Static rooms keep their shadow maps; only movement pays for new ones. */
  const shadowSeconds = useRef(0);
  const freshShadows = (seconds = 0.4) => {
    shadowSeconds.current = Math.max(shadowSeconds.current, seconds);
  };
  const lastPose = useRef<{
    eye: Vector3;
    rotation: Quaternion;
    floor: number;
  } | null>(null);
  const tourViews = () =>
    (live.current.doc.views ?? []).filter((v) => v.mode !== "plan");
  const jumpTo = (view: SavedView) => {
    dropCarry(false);
    transit.current = { time: 0, view, done: false };
    live.current.onJumpView?.(view);
  };
  useEffect(() => {
    if (!requested || !movement.current) return;
    tour.current = null;
    dropCarry(false);
    transit.current = { time: 0, view: requested, done: false };
  }, [requested]);
  const dropCarry = (commit: boolean, source?: XRInputSource) => {
    const holding = carry.current;
    carry.current = null;
    if (!holding) return;
    const result = commit ? holding.piece.result() : null;
    if (
      !result ||
      live.current.onLiveEdit?.({
        kind: "place",
        nodeId: holding.piece.id,
        ...result,
      }) === false
    )
      holding.piece.cancel();
    else pulse(source, 0.35, 40);
    freshShadows();
  };
  const pickUp = (id: string, at: Vector3 | null, held: boolean) => {
    const { built, doc, onLiveEdit } = live.current;
    if (!built || !onLiveEdit) return false;
    const target = liveTarget(doc, id, built.map);
    if (!target?.movable) return false;
    carry.current = {
      piece: new Carry(doc, built.map, target.id, at),
      held,
      latched: true,
    };
    return true;
  };
  useEffect(() => {
    const panel = new XRVariantPanel(live.current.doc, {
      chooseVariant: live.current.onVariant
        ? (option, value) => live.current.onVariant?.(option, value)
        : undefined,
      liveEdit: live.current.onLiveEdit
        ? (action) => void live.current.onLiveEdit?.(action)
        : undefined,
      getSwapCandidates: (nodeId) =>
        live.current.swapCandidates?.(nodeId) ?? [],
      map: () => live.current.built?.map,
      history: () => live.current.history,
      carry: (id) => void pickUp(id, null, false),
      jumpView: (view) => {
        tour.current = null;
        jumpTo(view);
      },
      tourActive: () => !!tour.current,
      toggleTour: () => {
        if (tour.current) {
          tour.current = null;
          panel.refresh();
          return;
        }
        panel.close();
        tour.current = { index: 0, wait: TOUR_SECONDS };
        jumpTo(tourViews()[0]);
      },
    });
    variantPanel.current = panel;
    scene.add(panel.group);
    const box = new PieceOutline();
    outline.current = box;
    scene.add(box.lines);
    return () => {
      panel.dispose();
      variantPanel.current = null;
      box.dispose();
      outline.current = null;
    };
    // Capabilities are fixed per host; every value is read through `live`.
  }, [scene, !!onVariant, !!onLiveEdit]);
  useEffect(() => {
    variantPanel.current?.updateDocument(doc);
    freshShadows();
  }, [doc, built]);
  useEffect(() => {
    variantPanel.current?.refresh();
  }, [history?.canUndo, history?.canRedo]);
  useEffect(() => {
    variantPanel.current?.setMessage(message ?? "");
  }, [message]);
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
    const c = new Mesh(
      new SphereGeometry(0.4, 16, 12),
      new MeshBasicMaterial({
        color: "black",
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        side: BackSide,
        toneMapped: false,
      }),
    );
    c.renderOrder = 10001;
    c.visible = false;
    c.userData.atelierRuntime = true;
    scene.add(c);
    curtain.current = c;
    const grips = [0, 1].map((i) => {
      const grip = gl.xr.getControllerGrip(i),
        geometry = new CapsuleGeometry(0.018, 0.08, 4, 8),
        material = new MeshBasicMaterial({
          color: "#708598",
          toneMapped: false,
        }),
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
      c.geometry.dispose();
      c.material.dispose();
      c.removeFromParent();
      curtain.current = null;
      grips.forEach(({ grip, model, geometry, material }) => {
        grip.remove(model);
        grip.removeFromParent();
        geometry.dispose();
        material.dispose();
      });
    };
  }, [scene, gl]);
  const triggerHeld = useRef(true),
    gripHeld = useRef(true),
    menuHeld = useRef<Record<string, boolean>>({}),
    interactRay = useRef(new Raycaster());
  const pointer = useRef<{
    group: Group;
    line: Line<BufferGeometry, LineBasicMaterial>;
    ring: Mesh<RingGeometry, MeshBasicMaterial>;
    laser: Line<BufferGeometry, LineBasicMaterial>;
    dot: Mesh<SphereGeometry, MeshBasicMaterial>;
  } | null>(null);
  useEffect(() => {
    const group = new Group(),
      line = new Line(
        new BufferGeometry(),
        new LineBasicMaterial({
          color: "#93d9a6",
          depthTest: false,
          // Tools are not lit by the room: daylight exposure turns them black.
          toneMapped: false,
        }),
      ),
      ring = new Mesh(
        new RingGeometry(0.18, 0.23, 32),
        new MeshBasicMaterial({
          color: "#93d9a6",
          side: DoubleSide,
          depthTest: false,
          toneMapped: false,
        }),
      ),
      laser = new Line(
        new BufferGeometry(),
        new LineBasicMaterial({
          color: "#a5c9ff",
          depthTest: false,
          transparent: true,
          opacity: 0.9,
          toneMapped: false,
        }),
      ),
      dot = new Mesh(
        new SphereGeometry(0.008, 12, 8),
        new MeshBasicMaterial({
          color: "#ffffff",
          depthTest: false,
          transparent: true,
          toneMapped: false,
        }),
      );
    ring.rotation.x = -Math.PI / 2;
    line.renderOrder = ring.renderOrder = 100;
    laser.renderOrder = 300;
    dot.renderOrder = 301;
    group.userData.atelierRuntime = true;
    for (const part of [line, ring, laser, dot]) part.frustumCulled = false;
    group.add(line, ring, laser, dot);
    scene.add(group);
    pointer.current = { group, line, ring, laser, dot };
    return () => {
      scene.remove(group);
      for (const part of [line, ring, laser, dot]) {
        part.geometry.dispose();
        part.material.dispose();
      }
      pointer.current = null;
    };
  }, [scene]);
  /** Classifying a node walks the whole document; the pointer asks every frame. */
  const classified = useRef<{
    doc: Project;
    built: BuiltScene;
    id: string;
    target: LiveTarget | null;
  } | null>(null);
  const classify = (id: string, built: BuiltScene) => {
    const doc = live.current.doc,
      last = classified.current;
    if (last?.doc === doc && last.built === built && last.id === id)
      return last.target;
    const target = liveTarget(doc, id, built.map);
    classified.current = { doc, built, id, target };
    return target;
  };
  /** What the pointer rests on: the panel always wins, it is drawn on top. */
  const aim = (origin: Vector3, direction: Vector3) => {
    const ray = interactRay.current;
    ray.set(origin, direction);
    ray.far = 8;
    const panel = variantPanel.current?.hit(ray);
    const hit = panel
      ? undefined
      : live.current.built &&
        ray.intersectObject(live.current.built.group, true).find(visibleHit);
    return { ray, panel, hit, object: ownerOf(hit?.object) };
  };
  const press = (
    target: ReturnType<typeof aim>,
    eye: Vector3,
    headRotation: Quaternion,
    source: XRInputSource,
  ) => {
    if (carry.current && !carry.current.held) {
      dropCarry(true, source);
      return;
    }
    if (target.panel) {
      variantPanel.current?.activate(target.panel.object);
      pulse(source, 0.2, 30);
      return;
    }
    tour.current = null;
    if (!target.object || !target.hit) return;
    pulse(source, 0.2, 30);
    freshShadows(1.2);
    const id = target.object.userData.atelierId as string;
    if (live.current.onInteract?.(id) === true) return;
    const map = live.current.built?.map;
    variantPanel.current?.open(
      id,
      eye,
      headRotation,
      map && livePartAt(target.hit, map),
    );
  };
  useFrame((_, delta, frame) => {
    const m = movement.current,
      s = gl.xr.getSession(),
      show = pointer.current;
    if (show)
      show.line.visible =
        show.ring.visible =
        show.laser.visible =
        show.dot.visible =
          false;
    outline.current?.show(null);
    if (!m || !s || !built || s.visibilityState !== "visible") {
      if (variantPanel.current && !m)
        variantPanel.current.group.visible = false;
      if (vignette.current) vignette.current.visible = false;
      if (m) {
        dropCarry(false);
        m.velocity.set(0, 0, 0);
        m.aiming = false;
        m.destination = null;
        m.latched = true;
        triggerHeld.current = gripHeld.current = true;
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
    const panel = variantPanel.current;
    if (panel) {
      panel.forward.set(0, 0, -1).applyQuaternion(headRotation).setY(0);
      if (panel.group.visible && panel.group.position.distanceTo(eye) > 3)
        panel.close();
    }
    let changed = false;
    if (m.calibrate && frame) {
      const raw = frame.getViewerPose(m.reference);
      if (raw) {
        const next = originForHead(raw.transform, m.origin, m.entryYaw);
        m.origin.copy(next.origin);
        m.yaw = next.yaw;
        m.calibrate = false;
        changed = true;
        const p = raw.transform.position,
          q = raw.transform.orientation;
        const turn = new Quaternion().setFromAxisAngle(
          new Vector3(0, 1, 0),
          m.yaw,
        );
        eye.set(p.x, p.y, p.z).applyQuaternion(turn).add(m.origin);
        headRotation.set(q.x, q.y, q.z, q.w).premultiply(turn);
        // First thing a wearer needs: where the tools are and which button.
        panel?.open(null, eye, headRotation);
        if (panel?.group.visible) panel.place(eye, headRotation, 0.7);
      }
    }
    if (tour.current && !transit.current) {
      tour.current.wait -= delta;
      if (tour.current.wait <= 0) {
        const views = tourViews();
        tour.current.index = (tour.current.index + 1) % views.length;
        tour.current.wait = TOUR_SECONDS;
        jumpTo(views[tour.current.index]);
      }
    }
    if (transit.current) {
      const fade = transit.current;
      fade.time += Math.min(delta, 0.05);
      if (!fade.done && fade.time >= FADE_OUT && frame) {
        const raw = frame.getViewerPose(m.reference);
        if (raw) {
          const { stand, yaw } = standForView(
            built.group,
            built.map,
            doc,
            fade.view,
            Math.max(0.8, raw.transform.position.y),
          );
          const next = originForHead(raw.transform, stand, yaw);
          m.origin.copy(next.origin);
          m.yaw = next.yaw;
          m.velocity.set(0, 0, 0);
          m.aiming = false;
          m.destination = null;
          m.latched = true;
          fade.done = changed = true;
          eye.set(stand.x, stand.y + raw.transform.position.y, stand.z);
          headRotation.setFromAxisAngle(new Vector3(0, 1, 0), yaw);
          if (panel?.group.visible) panel.place(eye, headRotation, 0.7);
        }
      }
      if (fade.done && fade.time >= FADE_OUT + FADE_IN) transit.current = null;
    }
    let leftPresent = false,
      rightPresent = false;
    for (const source of s.inputSources) {
      if (!isController(source)) continue;
      const buttons = source.gamepad!.buttons;
      const [x, z] = xrAxes(source);
      // A / X opens the menu anywhere, B / Y takes the last change back.
      for (const [index, action] of [
        [
          4,
          () => {
            tour.current = null;
            if (panel?.group.visible) panel.close();
            else panel?.open(null, eye, headRotation);
          },
        ],
        [
          5,
          () => {
            const history = live.current.history;
            if (carry.current) dropCarry(false);
            else if (history?.canUndo) history.undo();
            else return;
            pulse(source, 0.3, 40);
          },
        ],
      ] as const) {
        const key = `${source.handedness}:${index}`,
          pressed = buttons[index]?.pressed === true;
        if (pressed && menuHeld.current[key] === false) action();
        menuHeld.current[key] = pressed;
      }
      if (source.handedness === "left") leftPresent = true;
      if (source.handedness === "left" && settings.xrMove === "teleport") {
        const pressed = buttons[0]?.pressed === true;
        const reference = gl.xr.getReferenceSpace();
        const pose =
          reference && frame?.getPose(source.targetRaySpace, reference);
        if (pressed && pose && show) {
          tour.current = null;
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
          show.line.visible = true;
          show.line.geometry.setFromPoints(arc.points);
          show.line.material.color.set(arc.target ? "#93d9a6" : "#de977d");
          show.ring.visible = !!arc.target;
          if (arc.target)
            show.ring.position.copy(arc.target).add(new Vector3(0, 0.015, 0));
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
            pulse(source, 0.25, 25);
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
        else {
          tour.current = null;
          dampVelocity(m.velocity, desired, delta);
          const next = walkStep(
            built.group,
            eye,
            m.velocity.clone().multiplyScalar(Math.min(delta, 0.05)),
            m.origin.y,
            Math.max(0.8, eye.y - m.origin.y),
          );
          m.origin.add(next.clone().sub(eye));
          eye.copy(next);
          changed = true;
        }
      }
      if (source.handedness === "right") {
        rightPresent = true;
        if (Math.abs(x) < 0.25) m.latched = false;
        const holding = carry.current;
        if (holding) {
          // With a piece in hand the stick turns the piece, not the wearer.
          if (Math.abs(x) < 0.25) holding.latched = false;
          else if (Math.abs(x) > 0.65 && !holding.latched) {
            holding.latched = m.latched = true;
            holding.piece.rotate(-Math.sign(x) * 15);
            pulse(source, 0.15, 15);
          }
        } else if (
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
    // The right controller points; bare hands and simpler devices do too.
    const sources = [...s.inputSources];
    const pointing =
      sources.find((i) => isController(i) && i.handedness === "right") ??
      sources.find(
        (i) =>
          !isController(i) &&
          i.targetRayMode === "tracked-pointer" &&
          i.handedness !== "left",
      ) ??
      sources.find(
        (i) => !isController(i) && i.targetRayMode === "tracked-pointer",
      );
    // The reference space changes for the next frame: do not point with the old one.
    const reference = gl.xr.getReferenceSpace(),
      pose =
        pointing &&
        !changed &&
        reference &&
        frame?.getPose(pointing.targetRaySpace, reference);
    if (pointing && pose && show && !transit.current) {
      const p = pose.transform.position,
        q = pose.transform.orientation,
        origin = new Vector3(p.x, p.y, p.z),
        direction = new Vector3(0, 0, -1).applyQuaternion(
          new Quaternion(q.x, q.y, q.z, q.w),
        );
      const target = aim(origin, direction),
        controller = isController(pointing);
      const holding = carry.current;
      if (holding) {
        if (holding.piece.update(target.ray.ray, delta))
          pulse(pointing, 0.5, 25);
        freshShadows(0.2);
        outline.current?.show(
          holding.piece.object,
          holding.piece.blocked ? "#ff9a76" : "#93d9a6",
        );
        const end = ownerOf(holding.piece.object)!.getWorldPosition(
          new Vector3(),
        );
        show.laser.material.color.set(
          holding.piece.blocked ? "#ff9a76" : "#93d9a6",
        );
        show.laser.geometry.setFromPoints([origin, end]);
        show.laser.visible = true;
      } else {
        if (panel?.hover(target.panel?.object ?? null))
          pulse(pointing, 0.08, 8);
        const piece =
          target.object && live.current.onLiveEdit
            ? classify(target.object.userData.atelierId, built)
            : null;
        const selected = panel?.selection;
        const outlined =
          piece?.kind === "furniture"
            ? built.map.get(piece.id)
            : selected
              ? built.map.get(selected)
              : undefined;
        if (outlined && physicalVisible(outlined))
          outline.current?.show(outlined);
        const end =
          target.panel?.point ??
          target.hit?.point ??
          target.ray.ray.at(2, new Vector3());
        show.laser.material.color.set(
          target.panel || target.object ? "#a5c9ff" : "#667888",
        );
        show.laser.geometry.setFromPoints([origin, end]);
        show.laser.visible = true;
        if (target.panel || target.hit) {
          show.dot.visible = true;
          show.dot.position.copy(end);
          show.dot.scale.setScalar(Math.max(0.6, end.distanceTo(eye) * 0.6));
        }
      }
      if (controller) {
        const trigger = pointing.gamepad!.buttons[0]?.pressed === true,
          grip = pointing.gamepad!.buttons[1]?.pressed === true;
        if (trigger && !triggerHeld.current)
          press(target, eye, headRotation, pointing);
        if (grip && !gripHeld.current && !carry.current && target.hit) {
          tour.current = null;
          if (
            target.object &&
            pickUp(target.object.userData.atelierId, target.hit.point, true)
          )
            pulse(pointing, 0.4, 35);
        } else if (!grip && carry.current?.held) dropCarry(true, pointing);
        triggerHeld.current = trigger;
        gripHeld.current = grip;
      }
    }
    if (!rightPresent) {
      triggerHeld.current = gripHeld.current = true;
      if (carry.current?.held) dropCarry(false);
    }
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
    if (curtain.current) {
      const c = curtain.current,
        time = transit.current?.time;
      c.material.opacity =
        time === undefined
          ? 0
          : time < FADE_OUT || !transit.current!.done
            ? Math.min(1, time / FADE_OUT)
            : Math.max(0, 1 - (time - FADE_OUT) / FADE_IN);
      c.visible = c.material.opacity > 0.005;
      c.position.copy(eye);
    }
    if (shadowSeconds.current > 0) {
      shadowSeconds.current -= delta;
      gl.shadowMap.needsUpdate = true;
    }
    lastPose.current = { eye, rotation: headRotation, floor: m.origin.y };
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
      dropCarry(false);
      transit.current = tour.current = null;
      movement.current = null;
      session = null;
      const pose = lastPose.current;
      lastPose.current = null;
      restore?.();
      restore = undefined;
      onActive(false);
      if (pose) {
        const ahead = new Vector3(0, 0, -1).applyQuaternion(pose.rotation);
        live.current.onLeave?.(
          {
            position: pose.eye.toArray(),
            target: pose.eye.clone().add(ahead).toArray(),
            fov: 65,
          },
          pose.floor,
        );
      }
      invalidate();
      void publish();
    };
    const enter = async () => {
      const { built, roomId, camera } = live.current;
      // Request the session in the click's activation turn, without awaiting a
      // second capability probe. Support is refreshed separately by publish().
      if (!xr) throw Error((await diagnose()).message);
      lastPose.current = null;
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
      const shadowsFollow = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      freshShadows(1.5);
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
        gl.shadowMap.autoUpdate = shadowsFollow;
        await s.end();
        throw error;
      }
      // Hands and gaze have no buttons to poll; their pinch arrives as an event.
      const select = (event: XRInputSourceEvent) => {
        const source = event.inputSource,
          reference = gl.xr.getReferenceSpace();
        if (isController(source) || !reference || transit.current) return;
        const pose = event.frame.getPose(source.targetRaySpace, reference);
        if (!pose) return;
        const p = pose.transform.position,
          q = pose.transform.orientation;
        const viewer = gl.xr.getCamera();
        press(
          aim(
            new Vector3(p.x, p.y, p.z),
            new Vector3(0, 0, -1).applyQuaternion(
              new Quaternion(q.x, q.y, q.z, q.w),
            ),
          ),
          viewer.getWorldPosition(new Vector3()),
          viewer.getWorldQuaternion(new Quaternion()),
          source,
        );
      };
      s.addEventListener("select", select);
      restore = () => {
        s.removeEventListener("select", select);
        gl.xr.enabled = false;
        gl.shadowMap.autoUpdate = shadowsFollow;
        variantPanel.current?.close();
        outline.current?.show(null);
        if (curtain.current) curtain.current.visible = false;
        if (vignette.current) vignette.current.visible = false;
        if (pointer.current)
          for (const part of pointer.current.group.children)
            part.visible = false;
        camera.position.copy(pos);
        camera.quaternion.copy(rot);
        if (camera instanceof PerspectiveCamera)
          camera.updateProjectionMatrix();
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
  }, [gl, onReady, onActive, invalidate]);
  return null;
}
