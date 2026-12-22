import { t as uiText } from "../i18n";
import {
  resolveMeasurements,
  type MeasurementEndpoint,
} from "../document/dimensions";
import { physicalVisible } from "../scene-core/spatial-index";
import { RenderProfiler } from "./RenderProfiler";
import { TourHotspots } from "./TourHotspots";
import { useGraphics } from "./performance";
import { SpatialAudio } from "./SpatialAudio";
import { getEnvironmentTexture } from "../scene-core/environment-texture";
import {
  PlanNavigator,
  type CameraJump,
  type SavedView,
} from "./PlanNavigator";
import { WalkPreferences } from "./WalkPreferences";
import {
  measurementGraphics,
  sectionContains,
  sectionPlanes,
} from "./precision";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  Canvas,
  useThree,
  useFrame,
  type ThreeEvent,
} from "@react-three/fiber";
import { Grid } from "@react-three/drei";
import {
  ACESFilmicToneMapping,
  Raycaster,
  Vector2,
  BoxHelper,
  Vector3,
  Mesh,
  type Object3D,
} from "three";
import {
  defaultLighting,
  descendants,
  type Project,
  type CameraState,
} from "../document";
import {
  studioLighting,
  contrastBackdrop,
  backdropTexture,
  sceneExposure,
} from "./lighting";
import {
  AssetCache,
  buildScene,
  sceneBuildKey,
  syncSceneState,
  isolateScene,
} from "../scene-core";
import { WalkControls } from "./WalkControls";
import { Immersive, type XRAction } from "./Immersive";
import { CameraRail } from "./CameraRail";
import type { LiveHistory, XRSwapCandidate } from "./xr-panel";
import { useGuidedTour } from "./guided-tour";
import { livePartAt, type LiveEditAction } from "../scene-core/live-edit";
import { animateLiquidMaterials } from "../scene-core/physical-material";
import { Placement, WallDrawing, type PlacementRequest } from "./Placement";
import { SelectionControls } from "./SelectionControls";
import { AnchorControls } from "./AnchorControls";
import { surfaceSnap } from "../scene-core/snapping";
import { BehaviorPlayback } from "../scene-core/behavior-playback";
import { mirrorRig } from "./mirrors";
import { sectionCaps } from "../scene-core/section";
import { bakeInput } from "../document/bake";
import { GraphicsBoundary } from "./GraphicsBoundary";
import { CameraControls } from "./CameraControls";
import {
  GestureSession,
  defaultNavigation,
  readNavigation,
  inputOwnsKeyboard,
  type NavigationSettings,
} from "./interaction";
import { pickSceneNode } from "./picking";
import { roomCells } from "../document/spatial";
import { furnitureSelection } from "../document/organization";
import { navigationKey, type CameraNavigation } from "./navigation";
import { matches, useShortcuts, shortcutLabel } from "./shortcuts";
export type BuiltScene = Awaited<ReturnType<typeof buildScene>>;
export type ViewMode = "scene" | "product" | "plan" | "walk";
export interface ViewportProps {
  onGamepadView?: (direction: number) => void;
  onVariant?: (optionId: string, valueId: string) => void;
  /** Return false when the edit was refused. */
  onLiveEdit?: (action: LiveEditAction) => boolean | void;
  liveHistory?: LiveHistory;
  liveMessage?: string;
  /** Which surface of the piece was clicked, by material. */
  onPickPart?: (part: string | undefined) => void;
  /** Finishes change on the live meshes; panels that read them refresh here. */
  onMaterials?: () => void;
  swapCandidates?: (nodeId: string) => XRSwapCandidate[];
  activeViewId?: string | null;
  anchor?: { align: boolean; onDone: () => void };
  cameraJump?: CameraJump;
  onSaveView?: (
    name: string,
    camera: CameraState,
    mode: SavedView["mode"],
  ) => void;
  onRemoveView?: (id: string) => void;
  onRenameView?: (id: string, name: string) => void;
  onPublishView?: (id: string, value: boolean) => void;
  onEditView?: (
    id: string,
    patch: Partial<Pick<SavedView, "chapter" | "description" | "hotspot">>,
  ) => void;
  onOrderView?: (id: string, direction: number) => void;
  onTourView?: (view: SavedView) => void;
  /** A headset reached a saved camera. The page must keep its own view mode. */
  onXRView?: (view: SavedView) => void;
  measureMode?: boolean;
  onMeasure?: (a: MeasurementEndpoint, b: MeasurementEndpoint) => void;
  document: Project;
  cache: AssetCache;
  selected?: string | null;
  selection?: readonly string[];
  mode?: "select" | "translate" | "rotate" | "scale";
  onSelect?: (id: string | null, additive?: boolean) => void;
  onContext?: (id: string, x: number, y: number) => void;
  onTransforms?: (matrices: Record<string, number[]>) => void;
  onValidateTransforms?: (matrices: Record<string, number[]>) => void;
  onTransformError?: (message: string) => void;
  onInteractionChange?: (active: boolean) => void;
  proportions?: boolean;
  canSelect?: () => boolean;
  gesture?: GestureSession;
  navigationSettings?: NavigationSettings;
  onNavigationSettings?: (patch: Partial<NavigationSettings>) => void;
  onHint?: (message: string) => void;
  inputDisabled?: boolean;
  onReady?: (scene: BuiltScene) => void;
  onCamera?: (c: CameraState) => void;
  camera?: CameraState;
  guides?: boolean;
  isolated?: readonly string[] | null;
  snap?: boolean;
  navigationMode?: "select" | "orbit" | "pan";
  onNavigationReady?: (navigation: CameraNavigation | null) => void;
  children?: React.ReactNode;
  viewMode?: ViewMode;
  onViewMode?: (mode: ViewMode) => void;
  cutaway?: boolean;
  onCutaway?: (value: boolean) => void;
  eyeHeight?: number;
  roomId?: string;
  onEyeHeight?: (height: number) => void;
  placement?: PlacementRequest | null;
  wallDrawing?: {
    floorHeight?: number;
    height: number;
    thickness: number;
    onComplete: (a: Vector3, b: Vector3) => void;
  } | null;
  onXRReady?: (api: XRAction | null) => void;
  xrActive?: boolean;
  onXRActive?: (active: boolean) => void;
  onXRLeave?: (camera: CameraState, floor: number) => void;
  onOpenXRBrowser?: () => void;
}
function Contents(props: ViewportProps) {
  const [measureStart, setMeasureStart] = useState<{
    point: Vector3;
    endpoint: MeasurementEndpoint;
  } | null>(null);
  const behaviorPlayback = useRef(new BehaviorPlayback());
  const dimensionGraphics = useRef<ReturnType<
    typeof measurementGraphics
  > | null>(null);
  const draggingDimensions = useRef(false);
  const padSelected = useRef<string | null>(null),
    padOption = useRef(0);
  const behaviorTime = useRef(0),
    behaviorOverrides = useRef(new Map<string, boolean>());
  const { document: doc, cache, onSelect, onReady } = props;
  const [built, setBuilt] = useState<BuiltScene | null>(null);
  const [error, setError] = useState("");
  const [hoverId, setHoverId] = useState<string | null>(null);
  const { invalidate, camera, gl, scene, setEvents } = useThree();
  // With the mouse captured the browser freezes its coordinates: what the
  // visitor points at is the centre of the view, where the reticle is.
  useEffect(() => {
    setEvents({
      compute: (event, state) => {
        if (document.pointerLockElement === gl.domElement)
          state.pointer.set(0, 0);
        else
          state.pointer.set(
            (event.offsetX / state.size.width) * 2 - 1,
            -(event.offsetY / state.size.height) * 2 + 1,
          );
        state.raycaster.setFromCamera(state.pointer, state.camera);
      },
    });
  }, [setEvents, gl]);
  useEffect(() => {
    padSelected.current = props.selected ?? null;
    padOption.current = 0;
  }, [props.selected]);
  // Live edits copy the document. Only a different camera is a camera change.
  const authoredCamera = useRef(doc.camera);
  if (
    authoredCamera.current !== doc.camera &&
    JSON.stringify(authoredCamera.current) !== JSON.stringify(doc.camera)
  )
    authoredCamera.current = doc.camera;
  const desiredCamera = props.camera ?? authoredCamera.current;
  // Lightmaps belong to one exact lighting input. Remember it, so that editing a
  // baked scene rebuilds when the bake stops applying and not on every change.
  const lit = useRef<{ bake: Project["bake"]; input: string } | null>(null);
  if (!doc.bake) lit.current = null;
  else if (lit.current?.bake?.revision !== doc.bake.revision)
    lit.current = { bake: doc.bake, input: bakeInput(doc) };
  const buildKey = sceneBuildKey(doc, lit.current?.input);
  const [materialRevision, setMaterialRevision] = useState(0);
  const current = useRef({ doc, onReady });
  current.current = { doc, onReady };
  const ownedScene = useRef<BuiltScene | null>(null);
  const caps = useRef<ReturnType<typeof sectionCaps> | null>(null);
  useFrame(() => caps.current?.update());
  const sceneBuilds = useRef(0);
  useEffect(() => {
    if (!built || !hoverId || props.selection?.includes(hoverId)) return;
    const object = built.map.get(hoverId);
    if (!object) return;
    const helper = new BoxHelper(object, "#a1ada6");
    helper.material.transparent = true;
    helper.material.opacity = 0.65;
    scene.add(helper);
    invalidate();
    return () => {
      scene.remove(helper);
      helper.geometry.dispose();
      helper.material.dispose();
      invalidate();
    };
  }, [built, hoverId, props.selection, scene, invalidate]);
  const visibleScope = useMemo(() => {
    const ids =
      props.viewMode === "product"
        ? (props.selection ?? (props.selected ? [props.selected] : []))
        : props.isolated;
    return ids?.length
      ? new Set(ids.flatMap((id) => [...descendants(doc.nodes, id)]))
      : null;
  }, [
    doc.nodes,
    props.viewMode,
    props.selection,
    props.selected,
    props.isolated,
  ]);
  const liquids = useRef(false);
  useEffect(() => {
    liquids.current =
      !!built &&
      [...built.map.values()].some(
        (o) =>
          o instanceof Mesh &&
          (Array.isArray(o.material) ? o.material : [o.material]).some(
            (m) => m?.userData?.atelierLiquid,
          ),
      );
    invalidate();
  }, [built, materialRevision, invalidate]);
  useFrame((_, dt) => {
    if (!built) return;
    behaviorTime.current += Math.min(dt, 0.1);
    const dragging = props.gesture?.owner === "transform";
    if (dragging || draggingDimensions.current)
      dimensionGraphics.current?.preview(built.map);
    draggingDimensions.current = dragging;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (
      liquids.current &&
      animateLiquidMaterials(built.group, behaviorTime.current, reducedMotion)
    )
      invalidate();
    if (
      doc.nodes.some((n) => n.behavior) &&
      props.gesture?.owner !== "transform"
    ) {
      const animating = behaviorPlayback.current.update(
        built.group,
        behaviorTime.current,
        behaviorOverrides.current,
        reducedMotion,
      );
      if (
        animating ||
        doc.nodes.some(
          (n) =>
            n.behavior?.enabled &&
            (n.behavior.loop ||
              (n.behavior.kind === "spin" &&
                (behaviorOverrides.current.get(n.id) ?? n.behavior.active))),
        )
      ) {
        // A headset keeps its shadow maps until something moves.
        gl.shadowMap.needsUpdate = true;
        invalidate();
      }
    }
    for (const n of doc.nodes.filter(
      (n) =>
        n.surfaceRole &&
        ["ceiling", "north", "south", "east", "west"].includes(n.surfaceRole),
    )) {
      const o = built.map.get(n.id);
      if (!o) continue;
      if (visibleScope && !visibleScope.has(n.id)) {
        o.visible = false;
        continue;
      }
      const cutaway =
        props.cutaway !== false && props.viewMode !== "walk" && !props.xrActive;
      let hidden = false;
      if (cutaway) {
        const p =
          o.parent?.worldToLocal(camera.position.clone()) ?? camera.position;
        const room = doc.nodes.find((r) => r.id === n.parentId)?.roomConfig;
        hidden = n.surfaceRole === "ceiling" || props.viewMode === "plan";
        if (room) {
          const cells = roomCells(room),
            minX = Math.min(...cells.map((c) => c.x)),
            maxX = Math.max(...cells.map((c) => c.x + c.width)),
            minZ = Math.min(...cells.map((c) => c.z)),
            maxZ = Math.max(...cells.map((c) => c.z + c.depth));
          hidden ||=
            n.surfaceRole === "north"
              ? p.z < minZ
              : n.surfaceRole === "south"
                ? p.z > maxZ
                : n.surfaceRole === "east"
                  ? p.x > maxX
                  : n.surfaceRole === "west"
                    ? p.x < minX
                    : false;
        }
      }
      o.visible = n.visible && !hidden;
    }
  });
  useEffect(() => {
    const dispose = studioLighting(scene, gl, doc.lighting, built?.group);
    invalidate();
    return dispose;
  }, [scene, gl, invalidate, doc.lighting?.environment, built]);
  useEffect(() => {
    gl.toneMappingExposure = sceneExposure(doc.lighting);
    gl.clippingPlanes = sectionPlanes(doc.lighting?.section);
    invalidate();
  }, [doc.lighting, gl, invalidate]);
  useEffect(() => {
    const annotations = measurementGraphics(
      resolveMeasurements(doc).filter((m) => m.status === "ok"),
    );
    dimensionGraphics.current = annotations;
    scene.add(annotations.group);
    invalidate();
    return () => {
      scene.remove(annotations.group);
      dimensionGraphics.current = null;
      annotations.dispose();
    };
  }, [doc.measurements, doc.nodes, doc.levels, scene, invalidate]);
  useEffect(() => {
    setMeasureStart(null);
  }, [props.measureMode, props.viewMode, doc.id]);
  const behaviorKey = JSON.stringify(doc.nodes.map((n) => [n.id, n.behavior]));
  const mirrorKey = JSON.stringify(
    doc.nodes.map((n) => [n.id, n.mirror, n.matrix]),
  );
  useEffect(() => {
    behaviorOverrides.current.clear();
    behaviorPlayback.current.clear();
    behaviorTime.current = 0;
    invalidate();
  }, [doc.id, behaviorKey, invalidate]);
  const backdrop = useMemo(
    () =>
      built
        ? contrastBackdrop(
            built.group,
            (doc.lighting ?? defaultLighting).background,
          )
        : "",
    [built, doc.lighting, materialRevision],
  );
  useEffect(() => {
    if (!built) return;
    const custom = doc.lighting?.environment?.sky
      ? getEnvironmentTexture(built.group)
      : undefined;
    const texture = custom ?? backdropTexture(backdrop, doc.lighting);
    scene.background = texture;
    scene.backgroundRotation.set(
      0,
      ((doc.lighting?.environment?.hdrRotation ?? 0) * Math.PI) / 180,
      0,
    );
    scene.backgroundIntensity = custom
      ? (doc.lighting?.environment?.hdrIntensity ?? 1) * 20
      : 1;
    invalidate();
    return () => {
      scene.background = null;
      if (!custom) texture.dispose();
    };
  }, [built, backdrop, doc.lighting, scene, invalidate]);
  useEffect(() => {
    let stale = false;
    const buildStarted = performance.now();
    buildScene(current.current.doc, cache)
      .then((b) => {
        useGraphics.setState({ buildMs: performance.now() - buildStarted });
        if (stale) {
          b.dispose();
          return;
        }
        ownedScene.current?.dispose();
        ownedScene.current = b;
        gl.domElement.dataset.sceneBuilds = String(++sceneBuilds.current);
        syncSceneState(current.current.doc, b);
        setBuilt(b);
        setError("");
        current.current.onReady?.(b);
        invalidate();
      })
      .catch((e) => setError(String(e)));
    return () => {
      stale = true;
    };
  }, [buildKey, cache, invalidate]);
  useEffect(
    () => () => {
      ownedScene.current?.dispose();
      ownedScene.current = null;
    },
    [],
  );
  const notifyMaterials = useRef(props.onMaterials);
  notifyMaterials.current = props.onMaterials;
  /** Compile a new look before anyone sees it: no frozen frame on first use. */
  const warm = useCallback(
    async (looks: Object3D) => {
      const compiled = gl
        .compileAsync(looks, camera, scene)
        .then(() => undefined);
      await Promise.race([
        compiled,
        new Promise<void>((done) => setTimeout(done, 1500)),
      ]).catch(() => {});
    },
    [gl, camera, scene],
  );
  useEffect(() => {
    if (!built) return;
    syncSceneState(doc, built);
    invalidate();
    let stale = false;
    built
      .updateMaterials(doc, warm)
      .then((changed) => {
        if (!changed || stale) return;
        gl.domElement.dataset.materialUpdates = String(
          Number(gl.domElement.dataset.materialUpdates ?? 0) + changed,
        );
        setMaterialRevision((v) => v + 1);
        notifyMaterials.current?.();
        gl.shadowMap.needsUpdate = true;
        invalidate();
      })
      .catch((e) => {
        if (!stale) setError(String(e));
      });
    return () => {
      stale = true;
    };
  }, [built, doc, invalidate, warm, gl]);
  useEffect(() => {
    if (!built) return;
    const result = sectionCaps(built.group, doc.lighting?.section);
    caps.current = result;
    scene.add(result.group);
    result.update();
    invalidate();
    return () => {
      result.dispose();
      if (caps.current === result) caps.current = null;
    };
  }, [
    built,
    doc.nodes,
    doc.lighting?.section,
    materialRevision,
    scene,
    invalidate,
  ]);

  useEffect(() => {
    if (!built) return;
    const rig = mirrorRig(built.group);
    rig.setXR(props.xrActive ?? false);
    invalidate();
    return () => rig.dispose();
  }, [built, mirrorKey, props.xrActive, invalidate]);
  useEffect(() => {
    const lost = (e: Event) => {
      e.preventDefault();
      setError(
        uiText(
          "Se perdió el contexto gráfico. Guarda el proyecto y reconstruye la vista.",
        ),
      );
    };
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => gl.domElement.removeEventListener("webglcontextlost", lost);
  }, [gl]);
  useEffect(() => {
    const isolated =
      props.viewMode === "product"
        ? (props.selection ?? (props.selected ? [props.selected] : []))
        : props.isolated;
    if (!built || !isolated?.length) return;
    const selected = isolated.flatMap((id) => {
      const object = built.map.get(id);
      return object ? [object] : [];
    });
    if (!selected.length) return;
    const restore = isolateScene(built.group, selected);
    invalidate();
    return () => {
      restore();
      invalidate();
    };
  }, [
    built,
    doc,
    props.isolated,
    invalidate,
    props.viewMode,
    props.selection,
    props.selected,
  ]);
  const select = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (
        e.button !== 0 ||
        e.delta > 4 ||
        props.placement ||
        props.wallDrawing ||
        props.canSelect?.() === false
      )
        return;
      const id = built
        ? pickSceneNode(e.intersections, camera.position, doc, built.map)
        : null;
      if (id && props.viewMode === "walk") {
        let node = doc.nodes.find((n) => n.id === id);
        while (node && !node.behavior?.enabled)
          node = doc.nodes.find((n) => n.id === node!.parentId);
        if (node?.behavior) {
          behaviorOverrides.current.set(
            node.id,
            !(behaviorOverrides.current.get(node.id) ?? node.behavior.active),
          );
          invalidate();
          return;
        }
      }
      if (!id) return;
      if (built && props.onPickPart) {
        const hit = e.intersections.find((h) => {
          let o: Object3D | null = h.object;
          while (o && !o.userData.atelierId) o = o.parent;
          return o?.userData.atelierId === id;
        });
        props.onPickPart(hit && livePartAt(hit, built.map));
      }
      onSelect?.(id, e.ctrlKey || e.metaKey || e.shiftKey);
    },
    [
      onSelect,
      props.onPickPart,
      props.canSelect,
      props.placement,
      props.wallDrawing,
      props.viewMode,
      built,
      camera,
      doc,
    ],
  );
  const gamepadAction = (action: string) => {
    if (action === "pause" || action === "resume") {
      props.onHint?.(
        action === "pause"
          ? uiText("Mando en pausa · Menú para continuar")
          : uiText("Mando activo"),
      );
      return;
    }
    if (action === "previous-view" || action === "next-view") {
      props.onGamepadView?.(action === "next-view" ? 1 : -1);
      return;
    }
    if (action === "cancel") {
      padSelected.current = null;
      onSelect?.(null);
      return;
    }
    if (!built) return;
    if (action === "interact") {
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(0, 0), camera);
      ray.far = 4;
      const hit = ray
        .intersectObject(built.group, true)
        .find((h) => physicalVisible(h.object));
      let object = hit?.object;
      while (object && !object.userData.atelierId)
        object = object.parent ?? undefined;
      const id = object?.userData.atelierId as string | undefined;
      if (!id) return;
      let node = doc.nodes.find((n) => n.id === id);
      while (node && !node.behavior?.enabled)
        node = doc.nodes.find((n) => n.id === node!.parentId);
      if (node?.behavior) {
        behaviorOverrides.current.set(
          node.id,
          !(behaviorOverrides.current.get(node.id) ?? node.behavior.active),
        );
        invalidate();
        return;
      }
      padSelected.current = furnitureSelection(doc.nodes, id) ?? id;
      padOption.current = 0;
      onSelect?.(padSelected.current);
      props.onHint?.(
        uiText("X cambia variante · Cruceta cambia opción · B cierra"),
      );
      return;
    }
    const selected = padSelected.current ?? props.selected;
    if (!selected) return;
    const ids = descendants(doc.nodes, selected),
      options = doc.options.filter((o) => o.published && ids.has(o.nodeId));
    if (!options.length) return;
    if (action.includes("option")) {
      padOption.current =
        (padOption.current +
          (action === "next-option" ? 1 : -1) +
          options.length) %
        options.length;
      props.onHint?.(options[padOption.current].label);
      return;
    }
    const option = options[padOption.current % options.length],
      index = option.values.findIndex(
        (v) => v.id === (doc.selections[option.id] ?? option.initial),
      ),
      value =
        option.values[
          (index +
            (action === "previous-variant" ? -1 : 1) +
            option.values.length) %
            option.values.length
        ];
    props.onVariant?.(option.id, value.id);
    props.onHint?.(option.label + uiText(" · ") + value.label);
  };
  if (error) throw Error(error);
  return (
    <>
      {built && (
        <SpatialAudio
          doc={doc}
          cache={cache}
          built={built}
          volume={props.navigationSettings?.spatialVolume ?? 1}
          active={props.viewMode === "walk" || !!props.xrActive}
        />
      )}
      {built && (
        <primitive
          object={built.group}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            if (props.anchor) return;
            if (!props.measureMode) {
              select(e);
              return;
            }
            e.stopPropagation();
            if (e.button !== 0 || !props.gesture?.canClick()) return;
            const hit = e.intersections.find((h) => {
              let o: Object3D | null = h.object;
              while (o) {
                if (!o.visible) return false;
                o = o.parent;
              }
              return sectionContains(h.point, doc.lighting?.section);
            });
            if (!hit) return;
            const snapped = props.snap
              ? surfaceSnap(hit.object, hit.point)
              : null;
            const point = snapped?.point ?? hit.point;
            let owner: Object3D | null = hit.object;
            while (owner && !built.map.has(owner.userData.atelierId))
              owner = owner.parent;
            const endpoint: MeasurementEndpoint = owner
              ? {
                  nodeId: owner.userData.atelierId,
                  point: owner.worldToLocal(point.clone()).toArray(),
                }
              : { point: point.toArray() };
            if (!measureStart) {
              setMeasureStart({ point: point.clone(), endpoint });
              props.onHint?.(
                uiText("Primer punto marcado. Selecciona el segundo punto."),
              );
            } else if (measureStart.point.distanceTo(point) > 0.001) {
              try {
                props.onMeasure?.(measureStart.endpoint, endpoint);
              } catch (error) {
                props.onHint?.(
                  error instanceof Error ? error.message : String(error),
                );
                return;
              }
              setMeasureStart(null);
              props.onHint?.(
                uiText(
                  "Cota guardada. Marca otra pareja de puntos o pulsa Esc.",
                ),
              );
            }
          }}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            if (e.buttons || props.placement || props.wallDrawing) return;
            setHoverId(
              furnitureSelection(
                doc.nodes,
                pickSceneNode(e.intersections, camera.position, doc, built.map),
              ),
            );
          }}
          onPointerOut={() => setHoverId(null)}
          dispose={null}
          onContextMenu={(e: ThreeEvent<MouseEvent>) => {
            const id = built
              ? pickSceneNode(e.intersections, camera.position, doc, built.map)
              : null;
            if (id && props.onContext) {
              e.stopPropagation();
              e.nativeEvent.preventDefault();
              props.onContext(id, e.clientX, e.clientY);
            }
          }}
        />
      )}
      {props.guides && props.viewMode !== "walk" && !props.xrActive && (
        <Grid
          position={[0, -0.13, 0]}
          args={[30, 30]}
          cellSize={0.5}
          cellThickness={0.5}
          sectionSize={1}
          sectionColor="#a7ada1"
          cellColor="#818b82"
          fadeDistance={35}
          infiniteGrid
        />
      )}
      <CameraControls
        /* View targets are handled by the same camera transition as the editor. */
        built={built}
        cameraState={desiredCamera}
        view={props.viewMode ?? "scene"}
        setView={props.onViewMode}
        selection={props.selection ?? (props.selected ? [props.selected] : [])}
        gesture={props.gesture!}
        settings={props.navigationSettings ?? defaultNavigation}
        mouseMode={props.navigationMode ?? "select"}
        editTool={props.onTransforms ? props.mode : undefined}
        disabled={props.xrActive || props.inputDisabled}
        glide={!props.inputDisabled || !!props.cameraJump}
        onReady={props.onNavigationReady}
        onCamera={props.onCamera}
        onHint={props.onHint ?? (() => {})}
      />
      {built && props.onTourView && !props.xrActive && (
        <TourHotspots
          views={doc.views ?? []}
          built={built}
          onView={props.onTourView}
        />
      )}
      {built &&
        props.onTransforms &&
        props.selection &&
        props.viewMode !== "walk" &&
        !props.placement &&
        !props.wallDrawing &&
        !props.xrActive && (
          <SelectionControls
            built={built}
            document={doc}
            ids={props.selection}
            mode={props.mode ?? "select"}
            gesture={props.gesture!}
            navigationMode={props.navigationMode ?? "select"}
            settings={props.navigationSettings ?? defaultNavigation}
            onHint={props.onHint}
            disabled={
              props.inputDisabled || props.measureMode || !!props.anchor
            }
            snap={props.snap}
            proportions={props.proportions}
            onCommit={props.onTransforms}
            onValidate={props.onValidateTransforms}
            onInteraction={props.onInteractionChange}
            onError={props.onTransformError}
          />
        )}
      {built && props.anchor && props.onTransforms && !props.inputDisabled && (
        <AnchorControls
          built={built}
          doc={doc}
          ids={props.selection ?? []}
          align={props.anchor.align}
          gesture={props.gesture!}
          onCommit={props.onTransforms}
          onValidate={props.onValidateTransforms}
          onHint={props.onHint}
          onDone={props.anchor.onDone}
        />
      )}
      {props.viewMode === "walk" && !props.xrActive && (
        <WalkControls
          gamepad={props.navigationSettings?.gamepad}
          onGamepadAction={gamepadAction}
          jump={props.cameraJump}
          onError={props.onHint}
          built={built}
          height={props.eyeHeight ?? 1.65}
          organic={props.navigationSettings?.organicWalk ?? false}
          roomId={props.roomId}
          onCamera={props.onCamera}
          gesture={props.gesture!}
          sensitivity={props.navigationSettings?.sensitivity ?? 1}
          speed={props.navigationSettings?.walkSpeed ?? 1.3}
          disabled={props.inputDisabled}
        />
      )}
      {props.placement && (
        <Placement
          request={props.placement}
          built={built}
          snap={props.snap ?? true}
          snapStep={props.navigationSettings?.snapStep}
          gesture={props.gesture}
          onHint={props.onHint}
        />
      )}
      {props.wallDrawing && (
        <WallDrawing
          key={props.wallDrawing.floorHeight}
          {...props.wallDrawing}
          gesture={props.gesture}
        />
      )}
      {props.onXRReady && props.onXRActive && (
        <Immersive
          document={doc}
          onVariant={props.onVariant}
          onLiveEdit={props.onLiveEdit}
          history={props.liveHistory}
          message={props.liveMessage}
          swapCandidates={props.swapCandidates}
          onJumpView={props.onXRView}
          requested={props.cameraJump}
          onLeave={props.onXRLeave}
          built={built}
          roomId={props.roomId}
          settings={props.navigationSettings ?? defaultNavigation}
          onReady={props.onXRReady}
          onActive={props.onXRActive}
          onInteract={(id) => {
            let node = doc.nodes.find((n) => n.id === id);
            while (node && !node.behavior?.enabled)
              node = doc.nodes.find((n) => n.id === node!.parentId);
            if (node?.behavior) {
              behaviorOverrides.current.set(
                node.id,
                !(
                  behaviorOverrides.current.get(node.id) ?? node.behavior.active
                ),
              );
              invalidate();
              return true;
            }
            onSelect?.(id);
          }}
        />
      )}
    </>
  );
}
export function Viewport(props: ViewportProps) {
  const [mapScene, setMapScene] = useState<BuiltScene | null>(null);
  const [liveCamera, setLiveCamera] = useState(
    props.camera ?? props.document.camera,
  );
  const padView = useRef(-1);
  const [jump, setJump] = useState<CameraJump | undefined>();
  const [selectedViewId, setSelectedViewId] = useState<string | null>(null);
  // The host asks for cameras too (chapters, hotspots). Adopt the request while
  // rendering: the view mode it comes with must land in the same commit.
  const [requested, setRequested] = useState<CameraJump | undefined>();
  if (props.cameraJump !== requested) {
    setRequested(props.cameraJump);
    if (props.cameraJump) setJump(props.cameraJump);
  }
  // A fresh object per jump: asking twice for a camera returns to it twice.
  const jumpCamera = useMemo(
    () => (jump ? { ...jump.camera } : undefined),
    [jump],
  );
  const callbacks = useRef(props);
  callbacks.current = props;
  // Hosts that mirror our own camera back to us are not asking for a move.
  const published = useRef<CameraState | undefined>(undefined),
    hostCamera = useRef(props.camera);
  if (props.camera !== published.current) hostCamera.current = props.camera;
  const publishCamera = useCallback((c: CameraState) => {
    published.current = c;
    setLiveCamera(c);
    callbacks.current.onCamera?.(c);
  }, []);
  const publishScene = useCallback((b: BuiltScene) => {
    setMapScene(b);
    callbacks.current.onReady?.(b);
  }, []);
  useEffect(() => {
    setJump(undefined);
  }, [hostCamera.current, props.document.id]);

  const shortcuts = useShortcuts();
  const [localNavigation, setLocalNavigation] = useState(readNavigation);
  const settings = props.navigationSettings ?? localNavigation;
  const changeSettings = (patch: Partial<NavigationSettings>) => {
    const next = { ...settings, ...patch };
    setLocalNavigation(next);
    localStorage.setItem("atelier-navigation", JSON.stringify(next));
    props.onNavigationSettings?.(patch);
  };
  const [lockedLook, setLockedLook] = useState(false);
  const viewportElement = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const changed = () =>
      setLockedLook(
        !!document.pointerLockElement &&
          document.pointerLockElement ===
            viewportElement.current?.querySelector("canvas"),
      );
    document.addEventListener("pointerlockchange", changed);
    return () => document.removeEventListener("pointerlockchange", changed);
  }, []);
  const gesture = useMemo(() => new GestureSession(), []);
  const [hint, setHint] = useState("");
  const [localView, setLocalView] = useState<ViewMode>(
    props.document.camera.projection === "orthographic" ? "plan" : "scene",
  );
  const viewMode = props.viewMode ?? localView;
  const setView = props.onViewMode ?? setLocalView;
  const [xrApi, setXrApi] = useState<XRAction | null>(null),
    [xrActive, setXrActive] = useState(false),
    [xrMessage, setXrMessage] = useState("");
  // The headset renders through the page's camera. A mode chosen on the page
  // meanwhile waits for the session to end; its camera goes to the headset.
  const sceneMode = useRef(viewMode);
  if (!xrActive) sceneMode.current = viewMode;
  const [localCutaway, setLocalCutaway] = useState(
      props.document.lighting?.cutaway ?? true,
    ),
    [eyeHeight, setEyeHeight] = useState(
      () => Number(localStorage.getItem("atelier-eye-height")) || 1.65,
    );
  const eyeHeightRef = useRef(eyeHeight);
  eyeHeightRef.current = eyeHeight;
  const cutaway = props.cutaway ?? localCutaway;
  const setCutaway = (value: boolean) => {
    setLocalCutaway(value);
    props.onCutaway?.(value);
  };
  const initialCamera = useRef({
    position: props.document.camera.position,
    fov: 38,
    near: 0.02,
    far: 1000,
  });
  const navigation = useRef<CameraNavigation | null>(null);
  const transformed = useRef(false);
  const canSelect = useCallback(
    () =>
      gesture.canClick() &&
      !transformed.current &&
      !props.placement &&
      !props.wallDrawing &&
      !props.inputDisabled &&
      !xrActive,
    [
      props.placement,
      props.wallDrawing,
      props.inputDisabled,
      gesture,
      xrActive,
    ],
  );
  const interaction = useCallback(
    (active: boolean) => {
      if (active) {
        transformed.current = true;
        gesture.claim("transform");
      }
      props.onInteractionChange?.(active);
    },
    [props.onInteractionChange, gesture],
  );
  const [mode, setMode] = useState<"select" | "orbit" | "pan">("select");
  useEffect(() => {
    setMode("select");
  }, [props.mode]);
  const railViews = useMemo(
    () =>
      (props.document.views ?? []).filter(
        (v) => props.onTransforms || v.published,
      ),
    [props.document.views, !props.onTransforms],
  );
  const activeViewId = props.activeViewId ?? selectedViewId;
  const goToView = useCallback((v: SavedView) => {
    const p = callbacks.current;
    setSelectedViewId(v.id);
    if (p.onTourView) {
      // The host owns camera and mode; asking here as well would run it twice.
      p.onTourView(v);
      return;
    }
    setJump({
      id: crypto.randomUUID(),
      camera: v.camera,
      floor:
        v.mode === "walk"
          ? v.camera.position[1] - (p.eyeHeight ?? eyeHeightRef.current)
          : undefined,
    });
    (p.onViewMode ?? setLocalView)(v.mode);
  }, []);
  const guided = useGuidedTour(railViews, activeViewId, goToView);
  const ready = useCallback(
    (api: CameraNavigation | null) => {
      navigation.current = api;
      props.onNavigationReady?.(api);
    },
    [props.onNavigationReady],
  );
  return (
    <div
      className="scene-viewport"
      ref={viewportElement}
      tabIndex={0}
      aria-label={uiText("Navegación 3D")}
      title={uiText(
        "Flechas: desplazar cámara · Mayús + flechas: girar cámara · Alt + flechas: mover pieza · {0}: centrar",
        [shortcutLabel(shortcuts.frame)],
      )}
      onPointerDownCapture={(e) => {
        if (!(e.target instanceof HTMLCanvasElement)) return;
        gesture.begin(e);
        transformed.current = false;
        e.currentTarget.focus({ preventScroll: true });
      }}
      onPointerMoveCapture={(e) => {
        if (e.buttons) gesture.move(e);
      }}
      onContextMenuCapture={(e) => {
        if (!gesture.canClick()) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onKeyDown={(e) => {
        if (
          props.inputDisabled ||
          inputOwnsKeyboard(e.target) ||
          e.target !== e.currentTarget
        )
          return;
        if (matches(e, "select", shortcuts)) setMode("select");
        if (e.key === "Escape" && viewMode === "walk") {
          if (document.pointerLockElement) document.exitPointerLock();
          else setView("scene");
          e.stopPropagation();
          return;
        }
        if (matches(e, "walk", shortcuts)) {
          setView(viewMode === "walk" ? "scene" : "walk");
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (matches(e, "top", shortcuts)) setView("plan");
        else if (
          matches(e, "perspective", shortcuts) ||
          matches(e, "fit", shortcuts)
        )
          setView("scene");
        if (
          viewMode !== "walk" &&
          navigation.current &&
          navigationKey(e, navigation.current, shortcuts)
        )
          e.stopPropagation();
      }}
    >
      <GraphicsBoundary
        onFailure={() => {
          ready(null);
          interaction(false);
        }}
      >
        <Canvas
          onPointerMissed={(e) => {
            if (
              e.button === 0 &&
              canSelect() &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.shiftKey
            )
              props.onSelect?.(null);
          }}
          style={{ flex: "1 1 0%", minHeight: 0, height: "auto" }}
          aria-label={uiText("Visor 3D")}
          shadows
          frameloop="demand"
          dpr={[1, 1.5]}
          camera={initialCamera.current}
          gl={{
            antialias: true,
            toneMapping: ACESFilmicToneMapping,
            toneMappingExposure: 1,
          }}
          fallback={
            <div className="empty">
              {uiText("WebGL 2 no está disponible en este equipo.")}
            </div>
          }
        >
          <RenderProfiler />
          <Contents
            onGamepadView={(direction) => {
              const views =
                props.document.views?.filter(
                  (v) =>
                    v.mode === "walk" && (props.onTransforms || v.published),
                ) ?? [];
              if (!views.length) {
                setHint(uiText("Guarda vistas de recorrido para usar LB/RB."));
                return;
              }
              padView.current =
                (padView.current + direction + views.length) % views.length;
              const v = views[padView.current];
              setJump({
                id: crypto.randomUUID(),
                camera: v.camera,
                floor: v.camera.position[1] - (props.eyeHeight ?? eyeHeight),
              });
              setHint(v.name);
            }}
            {...props}
            onReady={publishScene}
            onCamera={publishCamera}
            camera={jumpCamera ?? hostCamera.current}
            cameraJump={jump}
            navigationSettings={settings}
            viewMode={sceneMode.current}
            onViewMode={setView}
            gesture={gesture}
            onHint={setHint}
            cutaway={cutaway}
            eyeHeight={props.eyeHeight ?? eyeHeight}
            onXRReady={setXrApi}
            onXRActive={setXrActive}
            onXRView={(v) => {
              setSelectedViewId(v.id);
              props.onXRView?.(v);
            }}
            onXRLeave={(camera, floor) => {
              // Carry on walking on screen from where the headset came off.
              if (viewMode !== "walk") return;
              const rise =
                floor + (props.eyeHeight ?? eyeHeight) - camera.position[1];
              const lift = ([x, y, z]: number[]) =>
                [x, y + rise, z] as [number, number, number];
              setJump({
                id: crypto.randomUUID(),
                instant: true,
                floor,
                camera: {
                  ...camera,
                  position: lift(camera.position),
                  target: lift(camera.target),
                },
              });
            }}
            xrActive={xrActive}
            navigationMode={mode}
            onNavigationReady={ready}
            canSelect={canSelect}
            onInteractionChange={interaction}
          />
        </Canvas>
      </GraphicsBoundary>
      <nav
        className="camera-controls"
        aria-label={uiText("Controles de cámara")}
      >
        <div className="view-switch" aria-label={uiText("Tipo de vista")}>
          {(["scene", "product", "plan", "walk"] as const).map((m, i) => (
            <button
              key={m}
              aria-pressed={viewMode === m}
              disabled={
                m === "product" && !(props.selection?.length || props.selected)
              }
              onClick={() => {
                setView(m);
                if (m === "walk") glFocus();
              }}
              title={
                [
                  uiText("Escena completa · {0}", [
                    shortcutLabel(shortcuts.perspective),
                  ]),
                  uiText("Aislar selección"),
                  uiText("Planta · {0}", [shortcutLabel(shortcuts.top)]),
                  uiText("Primera persona · {0}", [
                    shortcutLabel(shortcuts.walk),
                  ]),
                ][i]
              }
            >
              {m === "product" && (props.selection?.length ?? 0) > 1
                ? uiText("Conjunto · {0}", [props.selection!.length])
                : m === "product" &&
                    props.document.nodes.find(
                      (n) => n.id === props.selection?.[0],
                    )?.roomConfig
                  ? uiText("Estancia")
                  : [
                      uiText("Escena"),
                      uiText("Mueble"),
                      uiText("Planta"),
                      uiText("Recorrer"),
                    ][i]}
            </button>
          ))}
        </div>
        {viewMode !== "walk" && (
          <>
            <div className="camera-mode">
              <select
                aria-label={uiText("Acción del ratón")}
                value={mode}
                onChange={(e) =>
                  setMode(e.target.value as "select" | "orbit" | "pan")
                }
              >
                <option value="select">{uiText("Seleccionar")}</option>
                <option value="orbit">{uiText("Girar vista")}</option>
                <option value="pan">{uiText("Desplazar vista")}</option>
              </select>
            </div>
            <button
              aria-label={uiText("Alejar cámara")}
              title={uiText("Alejar · −")}
              onClick={() => navigation.current?.zoom(-0.2)}
            >
              −
            </button>
            <button
              aria-label={uiText("Acercar cámara")}
              title={uiText("Acercar · +")}
              onClick={() => navigation.current?.zoom(0.2)}
            >
              +
            </button>
            <button
              aria-label={uiText("Encuadrar toda la escena")}
              title={uiText("Encuadrar todo · 0")}
              onClick={() => navigation.current?.fit()}
            >
              {uiText("Encuadrar")}
            </button>
          </>
        )}
        {viewMode === "walk" ? (
          <label className="eye-height">
            {uiText("Altura")}{" "}
            <input
              aria-label={uiText("Altura de ojos")}
              type="number"
              step=".05"
              min=".8"
              max="2.2"
              value={eyeHeight}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v >= 0.8 && v <= 2.2) {
                  setEyeHeight(v);
                  props.onEyeHeight?.(v);
                  localStorage.setItem("atelier-eye-height", String(v));
                }
              }}
            />{" "}
            m
          </label>
        ) : (
          <button
            aria-pressed={cutaway}
            onClick={() => setCutaway(!cutaway)}
            title={uiText("Ocultar techo y paredes que tapan el interior")}
          >
            {uiText("Vista abierta")}
          </button>
        )}
        {viewMode === "walk" && !xrActive && (
          <>
            {!("__TAURI_INTERNALS__" in window) && (
              <button
                aria-pressed={lockedLook}
                onClick={() => {
                  if (document.pointerLockElement) document.exitPointerLock();
                  else {
                    const c = viewportElement.current?.querySelector("canvas");
                    c?.closest<HTMLElement>(".scene-viewport")?.focus();
                    void c
                      ?.requestPointerLock()
                      ?.catch(() =>
                        setHint(
                          uiText(
                            "No se pudo capturar el ratón. Puedes arrastrar para mirar.",
                          ),
                        ),
                      );
                  }
                }}
              >
                {lockedLook
                  ? uiText("Liberar ratón · Esc")
                  : uiText("Mirada libre")}
              </button>
            )}
            <details className="walk-preferences">
              <summary>{uiText("Ajustes de recorrido")}</summary>
              <div>
                <WalkPreferences value={settings} onChange={changeSettings} />
              </div>
            </details>
          </>
        )}
        {(viewMode === "walk" || xrActive) && (
          <button
            title={xrApi?.message ?? uiText("Iniciar sesión VR")}
            onClick={() => {
              if (!xrApi?.supported) {
                setXrMessage("Comprobando VR…");
                void xrApi?.check().then((d) => setXrMessage(d.message));
                return;
              }
              void (xrApi.active ? xrApi.exit() : xrApi.enter()).catch((e) =>
                setXrMessage(String(e)),
              );
            }}
          >
            {xrActive ? uiText("Salir de VR") : "VR"}
          </button>
        )}
        {!xrActive && (
          <PlanNavigator
            doc={props.document}
            built={mapScene}
            camera={liveCamera}
            view={viewMode}
            height={props.eyeHeight ?? eyeHeight}
            disabled={props.inputDisabled}
            onJump={(j, v) => {
              setJump(j);
              setView(v);
            }}
            onView={(v) => {
              setJump({
                id: crypto.randomUUID(),
                camera: v.camera,
                floor:
                  v.mode === "walk"
                    ? v.camera.position[1] - (props.eyeHeight ?? eyeHeight)
                    : undefined,
              });
              setView(v.mode);
            }}
            onSave={props.onSaveView}
            onRemove={props.onRemoveView}
            onRename={props.onRenameView}
            onPublish={props.onPublishView}
            onEdit={props.onEditView}
            onOrder={props.onOrderView}
          />
        )}
        {props.children && (
          <div className="camera-extras">{props.children}</div>
        )}
      </nav>
      {/* The upper sheet of a comparison follows the lower one: no rail there. */}
      {!xrActive &&
        !(props.inputDisabled && !props.onTransforms) &&
        railViews.length > 0 && (
        <CameraRail
          views={railViews}
          disabled={props.inputDisabled}
          activeId={activeViewId}
          playing={guided.playing}
          onPlay={guided.toggle}
          onSelect={goToView}
        />
      )}
      {hint && (
        <div
          className={`gesture-hint ${viewMode === "walk" ? "walk-status" : ""}`}
          role="status"
        >
          {hint}
        </div>
      )}
      {viewMode === "walk" && !xrActive && (
        <>
          {(settings.gamepad.enabled || lockedLook) && (
            <span className="walk-reticle" aria-hidden="true" />
          )}
          <div className="walk-hint">
            {uiText(
              "Arrastrar: mirar · WASD: caminar · Mayús: acelerar · Esc: salir",
            )}
          </div>
        </>
      )}
      {xrMessage && viewMode === "walk" && (
        <div className="viewport-message" role="status">
          {xrMessage}
          {props.onOpenXRBrowser && (
            <button onClick={props.onOpenXRBrowser}>
              {uiText("Abrir en navegador")}
            </button>
          )}
          <button
            onClick={() => {
              void xrApi?.check().then((d) => setXrMessage(d.message));
            }}
          >
            {uiText("Volver a comprobar")}
          </button>
          <button
            onClick={() => setXrMessage("")}
            aria-label={uiText("Cerrar aviso VR")}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
function glFocus() {
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>(".scene-viewport")?.focus(),
  );
}
