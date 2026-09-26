import { GuidedTutorial, type TutorialAction } from "./GuidedTutorial";
import { CreatorCredit } from "./CreatorCredit";
import { PhysicalMaterialPanel } from "./PhysicalMaterialPanel";
import { ShortcutHelp } from "./ShortcutHelp";
import { RecoveryPanel } from "./RecoveryPanel";
import { PhotoPanel } from "./PhotoPanel";
import { ScenariosPanel } from "./ScenariosPanel";
import {
  captureScenario,
  scenarioDocument,
} from "../../../packages/document/scenarios";
import { PrecisionPanel } from "./PrecisionPanel";
import { PublishedLinkPanel } from "./PublishedLinkPanel";
import { BudgetPanel } from "./BudgetPanel";
import { ModelMetadataPanel } from "./ModelMetadataPanel";
import { PlanImportPanel } from "./PlanImportPanel";
import { BehaviorPanel } from "./BehaviorPanel";
import { AudioPreferences } from "./AudioPreferences";
import { ResourcePacks } from "./ResourcePacks";
import { LegalNotices } from "./LegalNotices";
import { ReflectionPanel } from "./ReflectionPanel";
import { SceneTree } from "./SceneTree";
import {
  ActionPalette,
  useCommandAPI,
  type EditorAction,
} from "./ActionPalette";
import { LicensePanel } from "./LicenseGate";
import {
  matches,
  useShortcuts,
  shortcutLabel,
} from "../../../packages/viewer-runtime/shortcuts";
import {
  readNavigation,
  type NavigationSettings,
} from "../../../packages/viewer-runtime/interaction";
import { NavigationPreferences } from "./NavigationPreferences";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DialogBox, PanelResize } from "./EditorChrome";
import {
  Box3,
  Euler,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from "three";
import {
  AssetCache,
  buildScene,
  disposeSource,
  exportGLB,
  extractWorld,
  hasShear,
  importNodes,
  loadGLB,
  localDimensions,
} from "../../../packages/scene-core";
import {
  newProject,
  defaultLighting,
  defaultRoom,
  type RoomConfig,
  descendants,
  libraryVisible,
  validateProject,
  type CameraState,
  type LibraryAsset,
  type LibraryScope,
  type Project,
  type SceneNode,
} from "../../../packages/document";
import {
  Viewport,
  type BuiltScene,
  type ViewMode,
} from "../../../packages/viewer-runtime/Viewport";
import { Configurator } from "../../../packages/viewer-runtime/Configurator";
import { type CameraNavigation } from "../../../packages/viewer-runtime/navigation";
import { furnitureNudge } from "../../../packages/viewer-runtime/keyboard";
import {
  fitCamera,
  ImageRenderer,
} from "../../../packages/viewer-runtime/render";
import {
  publication,
  framerWrapper,
  type Publication,
} from "../../../packages/export-core";
import {
  configureRoom,
  wallMatrix,
} from "../../../packages/scene-core/architecture";
import {
  native,
  invoke,
  base64,
  unbase64,
  readAsset,
  storeAsset,
  recent,
  readProject,
  saveProject,
  saveThumbnail,
  deleteProject,
  saveOutput,
  listLibrary,
  saveLibrary,
  type Recent,
} from "./backend";
import { useEditor } from "./store";
import { CommandMenu, RibbonGroup, closeCommandMenus } from "./CommandMenu";
import { HomeScreen } from "./HomeScreen";
import { accessibleAccent, accents } from "../../../packages/ui/appearance";
import { packGLTF } from "../../../packages/scene-core/gltf";
import type { JSONDocument } from "@gltf-transform/core";
import {
  surfacePresets,
  type Surface,
} from "../../../packages/scene-core/surfaces";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import {
  selectionRoots,
  transformLocked,
  removeNodes,
} from "../../../packages/document/selection";
import {
  TransformSession,
  selectionCenter,
} from "../../../packages/scene-core/transform";
import { SaveQueue } from "./save-queue";
import { NumberField } from "./Fields";
import { ArrangementPanel } from "./ArrangementPanel";
import { StairPanel } from "./StairPanel";
import { AudioPanel } from "./AudioPanel";
import { PhysicsPanel } from "./PhysicsPanel";
import { SourcePanel } from "./SourcePanel";
import { bindSource } from "../../../packages/document/sources";
import { useAutomationAPI } from "./automation-api";
import { duplicateNodes } from "../../../packages/document/selection";
import { SceneInspector } from "./SceneInspector";
import { mergeRooms } from "../../../packages/scene-core/apartment";
import { TourPanel, type TourDraft } from "./TourPanel";
import { RoomControls } from "./RoomControls";
import { CatalogPanel } from "./CatalogPanel";
import { catalog, catalogNodes, type CatalogItem } from "./catalog";
import {
  makeTemplate,
  roomNodes,
  roomTemplates,
  type RoomTemplate,
} from "./templates";
import type { Support } from "../../../packages/viewer-runtime/Placement";
import { Mark } from "../../../packages/ui/Icons";
import { playSound } from "../../../packages/ui/sound";
import {
  createPlacementValidator,
  validatePlacement,
} from "../../../packages/scene-core/constraints";
import { OutputGallery } from "./OutputGallery";
import { CatalogManager } from "./CatalogManager";
import { ColorField } from "../../../packages/ui/ColorField";
import {
  catalogCollectionSchema,
  type CatalogCollection,
} from "../../../packages/document";
import { FilmPanel } from "./FilmPanel";
import { ComparisonPanel } from "./ComparisonPanel";
import { useVideoExport } from "./useVideoExport";
import { VideoProgress } from "./VideoProgress";
import { VideoJobsPanel } from "./VideoJobsPanel";
import { filmDuration, makeShot } from "../../../packages/document/film";
import {
  architectureIds,
  roomRoots,
  containingRoom,
  furnitureSelection,
} from "../../../packages/document/organization";

const cache = new AssetCache(readAsset);
type ExportResult = { id: string; path: string };
export function App() {
  const [tutorialRequest, setTutorialRequest] = useState(0);
  const state = useEditor();
  const doc = state.document;
  const [tourDraft, setTourDraft] = useState<TourDraft>({
    points: [],
    duration: 12,
    height: 1.65,
  });
  useEffect(
    () => setTourDraft({ points: [], duration: 12, height: 1.65 }),
    [doc?.id],
  );
  const [page, setPage] = useState<"home" | "editor">("home");
  const [toolTab, setToolTab] = useState<"edit" | "room" | "view" | "video">(
    "edit",
  );
  const [projectAction, setProjectAction] = useState<{
    kind: "rename" | "delete";
    project: Recent;
  } | null>(null);
  const [projectName, setProjectName] = useState("");
  const [recents, setRecents] = useState<Recent[]>([]);
  const [library, setLibrary] = useState<LibraryAsset[]>([]);
  const [built, setBuilt] = useState<BuiltScene | null>(null);
  const frameRoom = useRef<string | null>(null);
  const [camera, setCamera] = useState<CameraState | undefined>();
  const cameraRef = useRef<CameraState | undefined>(undefined);
  const saveQueue = useRef(new SaveQueue());
  const [cameraDirty, setCameraDirty] = useState(false);
  const navigationRef = useRef<CameraNavigation | null>(null);
  const navigationReady = useCallback((api: CameraNavigation | null) => {
    navigationRef.current = api;
  }, []);
  const [busy, setBusy] = useState("");
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [templateProgress, setTemplateProgress] = useState({
    done: 0,
    total: 0,
  });
  const [viewMode, setViewMode] = useState<ViewMode>("scene");
  const [roomEditId, setRoomEditId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{
    id: string;
    value: string;
  } | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [drawWall, setDrawWall] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [anchoring, setAnchoring] = useState(false),
    [anchorNormal, setAnchorNormal] = useState(false);
  useEffect(() => {
    setAnchoring(false);
  }, [state.selected, page]);
  const [measurementUnit, setMeasurementUnit] = useState<"m" | "cm" | "mm">(
    "m",
  );
  const [hierarchyOpen, setHierarchyOpen] = useState(
    () => localStorage.getItem("atelier-tree-open") !== "false",
  );
  useEffect(() => {
    if (!measuring) return;
    const stop = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMeasuring(false);
      }
    };
    window.addEventListener("keydown", stop, true);
    return () => window.removeEventListener("keydown", stop, true);
  }, [measuring]);
  const [sounds, setSounds] = useState(
    localStorage.getItem("atelier-sounds") === "true",
  );
  const [pending, setPending] = useState<{
    item: Pick<CatalogItem, "name">;
    nodes: SceneNode[];
    resources: Project["resources"];
    rootId: string;
    built: BuiltScene;
    support: Support;
    angle: number;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [theme, setTheme] = useState(
    localStorage.getItem("atelier-theme") ?? "system",
  );
  const [uiScale, setUiScale] = useState(
    localStorage.getItem("atelier-scale") ?? "auto",
  );
  const [accent, setAccent] = useState(
    localStorage.getItem("atelier-accent") ?? "#466b54",
  );
  const [appearanceReady, setAppearanceReady] = useState(!native);
  const [drawer, setDrawer] = useState(
    localStorage.getItem("atelier-library-open-v2") === "true",
  );
  const [showGrid, setShowGrid] = useState(
    localStorage.getItem("atelier-grid") === "true",
  );
  const [resourceTab, setResourceTab] = useState<"library" | "scene">(
    "library",
  );
  const [focus, setFocus] = useState(false);
  const [leftWidth, setLeftWidth] = useState(() =>
    Math.max(
      150,
      Math.min(320, Number(localStorage.getItem("atelier-left-width")) || 190),
    ),
  );
  const [rightWidth, setRightWidth] = useState(() =>
    Math.max(
      220,
      Math.min(360, Number(localStorage.getItem("atelier-right-width")) || 240),
    ),
  );
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const context = useCallback((id: string, x: number, y: number) => {
    if (!useEditor.getState().selection.includes(id))
      useEditor.getState().select(id);
    closeCommandMenus();
    setContextMenu({ x, y });
  }, []);
  const [isolated, setIsolated] = useState<string[] | null>(null);
  const shortcuts = useShortcuts();
  const [navigationSettings, setNavigationSettings] = useState(readNavigation);
  const [snap, setSnap] = useState(
    () => localStorage.getItem("atelier-snap") === "true",
  );
  useEffect(() => {
    localStorage.setItem(
      "atelier-navigation",
      JSON.stringify(navigationSettings),
    );
  }, [navigationSettings]);
  useEffect(() => {
    localStorage.setItem("atelier-snap", String(snap));
  }, [snap]);
  const changeNavigation = (patch: Partial<NavigationSettings>) =>
    setNavigationSettings((v) => ({ ...v, ...patch }));
  const selectTreeNode = (id: string, additive = false) => {
    const current = useEditor.getState();
    current.select(id, additive);
    setInspectorOpen(true);
    setSlot(0);
    const room = containingRoom(current.document?.nodes ?? [], id);
    if (room) setActiveRoomId(room.id);
    if (additive || navigationSettings.treeSelection === "keep") return;
    setIsolated(null);
    if (navigationSettings.treeSelection === "isolate") setViewMode("product");
    else if (viewMode !== "plan") setViewMode("scene");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => navigationRef.current?.frame?.([id])),
    );
  };
  const [dialog, setDialog] = useState<
    | null
    | "import"
    | "export"
    | "library"
    | "option"
    | "room"
    | "shortcuts"
    | "catalog"
    | "templates"
    | "film"
    | "comparison"
    | "outputs"
    | "catalog-manager"
    | "settings"
    | "recovery"
    | "precision"
    | "budget"
    | "plan-import"
    | "palette"
    | "resource-packs"
    | "published-link"
    | "photo"
    | "scenarios"
    | "video-jobs"
  >(null);
  const [importMode, setImportMode] = useState("scene");
  const [importUnits, setImportUnits] = useState<
      "m" | "cm" | "mm" | "in" | "ft"
    >("m"),
    [importUp, setImportUp] = useState<"Y" | "Z">("Y");
  const [publishScenarios, setPublishScenarios] = useState(false);
  const [publishAR, setPublishAR] = useState(false);
  const [staged, setStaged] = useState<{
    name: string;
    hash: string;
    nodes: SceneNode[];
    bytes: number;
    warnings: string[];
  } | null>(null);
  const [presentation, setPresentation] = useState<Publication | null>(null);
  const [presentationCache, setPresentationCache] = useState<AssetCache | null>(
    null,
  );
  const [preview, setPreview] = useState("");
  const [externalPreview, setExternalPreview] = useState(false);
  const [output, setOutput] = useState<ExportResult | null>(null);
  const [libName, setLibName] = useState("");
  const [scope, setScope] = useState("all-projects");
  const [scopeProjects, setScopeProjects] = useState<string[]>([]);
  const [category, setCategory] = useState("Mobiliario");
  const [search, setSearch] = useState("");
  const [optionName, setOptionName] = useState("Acabado");
  const [optionType, setOptionType] = useState<
    "color" | "material" | "visibility" | "model"
  >("color");
  const [alternativeId, setAlternativeId] = useState("");
  const [optionColors, setOptionColors] = useState([
    "#c5b9a6",
    "#67735a",
    "#a46548",
  ]);
  const [optionLabels, setOptionLabels] = useState([
    "Lino",
    "Oliva",
    "Arcilla",
  ]);
  const [slot, setSlot] = useState(0);
  const selectNode = useCallback((id: string | null, additive?: boolean) => {
    const nodes = useEditor.getState().document?.nodes ?? [];
    const picked = furnitureSelection(nodes, id);
    useEditor.getState().select(picked, additive);
    if (id) setInspectorOpen(true);
    const room = containingRoom(nodes, id);
    if (room) setActiveRoomId(room.id);
    if (id) {
      const parents: Record<string, boolean> = {};
      let node = nodes.find((n) => n.id === picked);
      while (node?.parentId) {
        parents[node.parentId] = true;
        node = nodes.find((n) => n.id === node!.parentId);
      }
      setExpanded((current) => ({ ...current, ...parents }));
      requestAnimationFrame(() =>
        document
          .querySelector(".tree-node.selected")
          ?.scrollIntoView({ block: "nearest" }),
      );
    }
    setSlot(0);
  }, []);
  const [duration, setDuration] = useState(5);
  const [videoSource, setVideoSource] = useState<"orbit" | "sequence">("orbit");
  const [videoQuality, setVideoQuality] = useState("balanced");
  const videoSeconds =
    videoSource === "sequence"
      ? filmDuration(doc?.film?.shots ?? [])
      : duration;
  const [orbitDegrees, setOrbitDegrees] = useState(90);
  const [fps, setFps] = useState(30);
  const [resolution, setResolution] = useState("1280x720");
  const [transparent, setTransparent] = useState(false);
  const [encoder, setEncoder] = useState("");
  const { videoActive, exportVideo } = useVideoExport({
    doc,
    getCamera: () => cameraRef.current,
    cache,
    settings: {
      resolution,
      fps,
      seconds: videoSeconds,
      quality: videoQuality,
      source: videoSource,
      orbitDegrees,
      transparent,
    },
    onOutput: setOutput,
    onNotice: setNotice,
    onPhase: setBusy,
  });
  const [interacting, setInteracting] = useState(false);
  const [compare, setCompare] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomConfig>(defaultRoom);
  const [proportions, setProportions] = useState(true);
  const [globalCatalogs, setGlobalCatalogs] = useState<CatalogCollection[]>([]);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  useEffect(() => {
    void (
      native
        ? invoke<unknown[]>("catalogs_read")
        : Promise.resolve(
            JSON.parse(localStorage.getItem("atelier-catalogs") ?? "[]"),
          )
    )
      .then((v) =>
        setGlobalCatalogs(
          v.map((c: unknown) => catalogCollectionSchema.parse(c)),
        ),
      )
      .catch((e) => setError(String(e)));
  }, []);
  useEffect(() => {
    if (dialog !== "catalog" && dialog !== "catalog-manager")
      setReplaceId(null);
  }, [dialog]);
  const saveGlobalCatalogs = async (catalogs: CatalogCollection[]) => {
    if (native) await invoke("catalogs_save", { catalogs });
    else localStorage.setItem("atelier-catalogs", JSON.stringify(catalogs));
    setGlobalCatalogs(catalogs);
  };
  const placementLimits = true;
  const fileRef = useRef<HTMLInputElement>(null);
  const selected = doc?.nodes.find((n) => n.id === state.selected);
  const rooms = useMemo(() => roomRoots(doc?.nodes ?? []), [doc]);
  const hiddenArchitecture = useMemo(
    () => architectureIds(doc?.nodes ?? []),
    [doc],
  );
  const activeRoom =
    containingRoom(doc?.nodes ?? [], state.selected, rooms) ??
    rooms.find((r) => r.id === activeRoomId) ??
    rooms[0];
  const sceneContext = !selected || rooms.some((r) => r.id === selected.id);
  const roomSurfaces =
    doc?.nodes.filter(
      (n) =>
        hiddenArchitecture.has(n.id) &&
        (!activeRoom ||
          containingRoom(doc.nodes, n.id, rooms)?.id === activeRoom.id) &&
        !doc.nodes.some((c) => c.parentId === n.id),
    ) ?? [];
  const selectedRoots = useMemo(
    () => (doc ? selectionRoots(doc.nodes, state.selection) : []),
    [doc, state.selection],
  );
  const selectedObjects = useMemo(
    () =>
      selectedRoots.flatMap((n) => {
        const o = built?.map.get(n.id);
        return o ? [o] : [];
      }),
    [selectedRoots, built],
  );
  const multiple = state.selection.length > 1;
  const selectionLocked =
    !!doc && selectedRoots.some((n) => transformLocked(doc.nodes, n.id));
  const selectionPivot = useMemo(
    () => selectionCenter(selectedObjects),
    [selectedObjects],
  );
  const object = selected ? built?.map.get(selected.id) : undefined;
  const selectionObject = useMemo(
    () =>
      multiple && built
        ? extractWorld(built.group, new Set(state.selection))
        : object,
    [multiple, built, state.selection, object],
  );
  const isMesh = object instanceof Mesh;
  const materials = isMesh
    ? Array.isArray(object.material)
      ? object.material
      : [object.material]
    : [];
  const activeMaterial = materials[slot];
  const material =
    activeMaterial instanceof MeshStandardMaterial ? activeMaterial : undefined;
  const run = useCallback(async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      playSound("error");
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }, []);
  useEffect(() => {
    void catalog()
      .then(setCatalogItems)
      .catch((e) => setError(String(e)));
  }, []);
  useEffect(() => {
    localStorage.setItem("atelier-sounds", String(sounds));
  }, [sounds]);
  useEffect(
    () => () => {
      pending?.built.dispose();
    },
    [pending?.built],
  );
  useEffect(() => {
    if (dialog)
      document
        .querySelectorAll<HTMLDetailsElement>(".create-menu[open]")
        .forEach((el) => {
          el.open = false;
        });
  }, [dialog]);
  const refresh = useCallback(async () => {
    setRecents(await recent());
    setLibrary(await listLibrary());
  }, []);
  useEffect(() => {
    void refresh().catch((e) => setError(String(e)));
    return () => {
      void cache.dispose();
    };
  }, [refresh]);
  useEffect(() => {
    if (native)
      void invoke<{ theme: string; accent: string; scale: number } | null>(
        "appearance_read",
      )
        .then((a) => {
          if (a) {
            setTheme(a.theme);
            setAccent(a.accent);
            setUiScale(a.scale === 0 ? "auto" : String(a.scale));
          }
          setAppearanceReady(true);
        })
        .catch((e) => {
          setError(String(e));
          setAppearanceReady(true);
        });
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
      const colors = accessibleAccent(
        accent,
        document.documentElement.dataset.theme === "dark",
      );
      document.documentElement.style.setProperty("--accent", colors.color);
      document.documentElement.style.setProperty("--on-accent", colors.on);
      document.documentElement.style.setProperty(
        "--selected",
        `color-mix(in srgb, ${colors.color} 17%, var(--panel))`,
      );
    };
    update();
    media.addEventListener("change", update);
    localStorage.setItem("atelier-theme", theme);
    localStorage.setItem("atelier-accent", accent);
    return () => media.removeEventListener("change", update);
  }, [theme, accent]);
  useEffect(() => {
    if (native && appearanceReady)
      void invoke("appearance_save", {
        theme,
        accent,
        scale: uiScale === "auto" ? 0 : Number(uiScale),
      }).catch((e) => setError(String(e)));
  }, [theme, accent, uiScale, appearanceReady]);
  const [autoScale, setAutoScale] = useState(() =>
    innerWidth >= 1440 && innerHeight >= 900 ? 110 : 100,
  );
  const effectiveScale = uiScale === "auto" ? autoScale : Number(uiScale);
  useEffect(() => {
    const resize = () =>
      setAutoScale(innerWidth >= 1440 && innerHeight >= 900 ? 110 : 100);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    document.documentElement.style.fontSize = `${(14 * effectiveScale) / 100}px`;
    document.documentElement.style.setProperty(
      "--ui-factor",
      String(effectiveScale / 100),
    );
    localStorage.setItem("atelier-scale", uiScale);
  }, [uiScale, effectiveScale]);
  useEffect(() => {
    closeCommandMenus();
    setContextMenu(null);
  }, [dialog, projectAction, toolTab, page]);
  useEffect(() => {
    localStorage.setItem("atelier-library-open-v2", String(drawer));
    localStorage.setItem("atelier-grid", String(showGrid));
  }, [drawer, showGrid]);
  useEffect(() => {
    localStorage.setItem("atelier-left-width", String(leftWidth));
    localStorage.setItem("atelier-right-width", String(rightWidth));
  }, [leftWidth, rightWidth]);
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const wheel = (e: WheelEvent) => {
      if (
        !e.ctrlKey &&
        strip.scrollWidth > strip.clientWidth &&
        Math.abs(e.deltaY) > Math.abs(e.deltaX)
      ) {
        e.preventDefault();
        strip.scrollLeft += e.deltaY;
      }
    };
    strip.addEventListener("wheel", wheel, { passive: false });
    return () => strip.removeEventListener("wheel", wheel);
  }, [drawer, focus, resourceTab, page]);
  useEffect(() => {
    if (contextMenu)
      document
        .querySelector<HTMLButtonElement>(".context-menu button")
        ?.focus();
  }, [contextMenu]);
  const renderImage = useCallback(
    async (
      document: Project,
      width = 1280,
      height = 720,
      alpha = false,
      resourceCache = cache,
    ) => {
      const scene = await buildScene(document, resourceCache);
      let renderer: ImageRenderer | undefined;
      try {
        renderer = new ImageRenderer(
          scene.group,
          width,
          height,
          alpha,
          document.lighting,
        );
        await renderer.warm(document.camera);
        return await renderer.png(document.camera);
      } finally {
        renderer?.dispose();
        scene.dispose();
      }
    },
    [],
  );
  const save = useCallback(async () => {
    const d = useEditor.getState().document;
    if (!d) return;
    const frozen = validateProject({
      ...d,
      camera: cameraRef.current ?? d.camera,
      modified: new Date().toISOString(),
    });
    return saveQueue.current.enqueue(async () => {
      await saveProject(frozen);
      let thumbnailFailed = false;
      try {
        const thumbnail = await renderImage(frozen, 480, 300);
        await saveThumbnail(
          frozen.id,
          `data:image/png;base64,${base64(thumbnail)}`,
        );
      } catch {
        thumbnailFailed = true;
      }
      if (useEditor.getState().document === d) {
        useEditor.setState({ document: frozen });
        useEditor.getState().markSaved(frozen);
      }
      if (JSON.stringify(cameraRef.current) === JSON.stringify(frozen.camera))
        setCameraDirty(false);
      await refresh();
      setNotice(
        thumbnailFailed
          ? "Proyecto guardado. No se pudo actualizar la miniatura."
          : "Proyecto guardado en disco.",
      );
    });
  }, [refresh, renderImage]);
  useEffect(() => {
    if (!native) return;
    const listener = getCurrentWindow().onCloseRequested(async (event) => {
      event.preventDefault();
      if (videoActive) {
        setError("Termina o cancela la exportación antes de cerrar.");
        return;
      }
      try {
        if (useEditor.getState().document) await save();
        await invoke("close_app");
      } catch (e) {
        setError(`No se pudo guardar antes de cerrar: ${String(e)}`);
      }
    });
    return () => {
      void listener.then((unlisten) => unlisten());
    };
  }, [save, videoActive]);
  useEffect(() => {
    const id = setInterval(() => {
      const s = useEditor.getState();
      if (
        s.document &&
        (s.document !== s.saved || cameraDirty) &&
        !busy &&
        !videoActive &&
        !interacting
      )
        void run("Autoguardando…", save);
    }, 45000);
    return () => clearInterval(id);
  }, [busy, videoActive, interacting, cameraDirty, run, save]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const key = e.key.toLowerCase();
      // Escape always cancels an active insertion, including while focus is
      // being restored from the catalog dialog to an inspector field.
      if (
        key === "escape" &&
        (pending || drawWall) &&
        !dialog &&
        !videoActive
      ) {
        e.preventDefault();
        setPending(null);
        setDrawWall(false);
        setNotice("Colocación cancelada.");
        return;
      }
      if (
        native &&
        (e.ctrlKey || e.metaKey) &&
        ["+", "=", "-", "0"].includes(key)
      )
        e.preventDefault();
      if (matches(e, "save", shortcuts)) {
        e.preventDefault();
        if (doc && !busy && !videoActive && !interacting)
          void run("Guardando…", save);
        return;
      }
      if (
        matches(e, "help", shortcuts) &&
        !dialog &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        setDialog("shortcuts");
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable) ||
        (e.target instanceof HTMLElement &&
          !!e.target.closest(
            ".library-drawer, .context-menu, .command-popover",
          )) ||
        contextMenu ||
        dialog ||
        presentation ||
        preview ||
        busy ||
        videoActive ||
        interacting ||
        page !== "editor"
      )
        return;
      if (
        viewMode !== "walk" &&
        !compare &&
        !pending &&
        selected &&
        !selectionLocked &&
        ((e.altKey &&
          [
            "arrowup",
            "arrowdown",
            "arrowleft",
            "arrowright",
            "pageup",
            "pagedown",
          ].includes(key)) ||
          ["[", "]", "{", "}"].includes(key))
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 0.01 : 0.1;
        try {
          if (["[", "]", "{", "}"].includes(key)) {
            const center = selectionCenter(selectedObjects),
              angle =
                ((key === "[" || key === "{" ? -1 : 1) *
                  (e.shiftKey ? 90 : 15) *
                  Math.PI) /
                180;
            transformTogether(
              new Matrix4()
                .makeTranslation(...center.toArray())
                .multiply(new Matrix4().makeRotationY(angle))
                .multiply(
                  new Matrix4().makeTranslation(
                    ...center.clone().negate().toArray(),
                  ),
                ),
            );
          } else
            transformTogether(
              new Matrix4().makeTranslation(
                ...furnitureNudge(
                  cameraRef.current ?? doc!.camera,
                  key,
                  step,
                ).toArray(),
              ),
            );
        } catch (error) {
          setNotice(String(error));
        }
        return;
      }
      if (key === "escape") {
        setPending(null);
        setDrawWall(false);
        if (viewMode === "walk") setViewMode("scene");
        return;
      }
      if (pending) {
        if (key === "r") {
          e.preventDefault();
          setPending((p) => (p ? { ...p, angle: (p.angle + 90) % 360 } : p));
        }
        return;
      }
      if (drawWall) return;
      if (matches(e, "walk", shortcuts)) {
        setViewMode((v) => (v === "walk" ? "scene" : "walk"));
        e.preventDefault();
        return;
      }
      if (viewMode === "walk") return;
      if (matches(e, "rename", shortcuts) && selected && !compare) {
        e.preventDefault();
        setRenaming({ id: selected.id, value: selected.name });
        return;
      }
      if (
        compare &&
        (
          [
            "undo",
            "redo",
            "duplicate",
            "delete",
            "move",
            "rotate",
            "scale",
          ] as const
        ).some((id) => matches(e, id, shortcuts))
      )
        return;
      const action = (id: Parameters<typeof matches>[1]) =>
        matches(e, id, shortcuts);
      if (action("undo")) {
        e.preventDefault();
        state.undo();
      } else if (action("redo")) {
        e.preventDefault();
        state.redo();
      } else if (action("duplicate")) {
        e.preventDefault();
        duplicate();
      } else if (action("delete")) {
        e.preventDefault();
        removeSelection();
      } else if (action("focus")) {
        e.preventDefault();
        setFocus((value) => !value);
      } else if (action("frame")) {
        e.preventDefault();
        navigationRef.current?.frame?.(state.selection);
      } else if (action("library")) {
        e.preventDefault();
        setFocus(false);
        setDrawer((value) => !value);
      } else if (action("select")) {
        e.preventDefault();
        useEditor.setState({ tool: "select" });
      } else if (action("move")) {
        e.preventDefault();
        useEditor.setState({ tool: "translate" });
      } else if (action("rotate")) {
        e.preventDefault();
        useEditor.setState({ tool: "rotate" });
      } else if (action("scale")) {
        e.preventDefault();
        useEditor.setState({ tool: "scale" });
      } else if (action("help")) {
        e.preventDefault();
        setDialog("shortcuts");
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [
    shortcuts,
    state,
    object,
    selectionObject,
    built,
    run,
    save,
    doc,
    busy,
    videoActive,
    interacting,
    dialog,
    presentation,
    preview,
    page,
    contextMenu,
    compare,
    pending,
    drawWall,
    viewMode,
  ]);
  useEffect(() => {
    if (!native) return;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey && !(e.target instanceof HTMLCanvasElement))
        e.preventDefault();
    };
    window.addEventListener("wheel", wheel, { passive: false });
    return () => window.removeEventListener("wheel", wheel);
  }, []);
  const onReady = useCallback((b: BuiltScene) => {
    setBuilt(b);
    const room = frameRoom.current ? b.map.get(frameRoom.current) : undefined;
    if (room) {
      frameRoom.current = null;
      setCamera(fitCamera(room));
    }
  }, []);
  const onCamera = useCallback((c: CameraState) => {
    cameraRef.current = c;
    const savedCamera = useEditor.getState().document?.camera;
    if (savedCamera)
      setCameraDirty(
        c.projection !== savedCamera.projection ||
          Math.abs((c.verticalSpan ?? 0) - (savedCamera.verticalSpan ?? 0)) >
            1e-5 ||
          [...c.position, ...c.target, c.fov].some(
            (v, i) =>
              Math.abs(
                v -
                  [
                    ...savedCamera.position,
                    ...savedCamera.target,
                    savedCamera.fov,
                  ][i],
              ) > 1e-5,
          ),
      );
  }, []);
  const openDoc = (d: Project) => {
    setAnchoring(false);
    setMeasuring(false);
    state.open(d);
    setPage("editor");
    setCamera(d.camera);
    cameraRef.current = d.camera;
    setCameraDirty(false);
    setBuilt(null);
    setCompare(null);
    setIsolated(null);
    setPending(null);
    setDrawWall(false);
    setViewMode(d.camera.projection === "orthographic" ? "plan" : "scene");
  };
  const startTutorial = async (projectId?: string) => {
    if (doc && (doc !== state.saved || cameraDirty)) await save();
    const next = projectId
      ? await readProject(projectId)
      : newProject("Práctica de Atelier");
    await saveProject(next);
    openDoc(next);
    await refresh();
    setDialog(null);
    setFocus(false);
    setHierarchyOpen(true);
    setInspectorOpen(true);
    setToolTab("edit");
    return next.id;
  };
  const tutorialAction = (action: TutorialAction) => {
    setFocus(false);
    setHierarchyOpen(true);
    setInspectorOpen(true);
    if (action === "room") {
      setRoomEditId(null);
      setRoom(defaultRoom);
      setDialog("room");
    }
    if (action === "furniture") {
      setReplaceId(null);
      setDialog("catalog");
    }
    if (action === "navigate") {
      setViewMode("scene");
      navigationRef.current?.fit();
      document.querySelector<HTMLElement>(".scene-viewport")?.focus();
    }
    if (action === "edit") {
      const node =
        doc?.nodes.find((n) => n.catalogId) ??
        doc?.nodes.find(
          (n) =>
            !n.surfaceRole &&
            !n.roomConfig &&
            doc.nodes.some((r) => r.id === n.parentId && r.roomConfig),
        );
      if (node) {
        selectNode(node.id);
        useEditor.setState({ tool: "translate" });
      }
    }
    if (action === "save") void run("Guardando proyecto…", save);
    if (action === "present")
      void run("Preparando presentación…", showPresentation);
    if (action === "export") setDialog("export");
  };
  const makeNew = async () => {
    if (doc && doc !== state.saved) await save();
    openDoc(newProject());
  };
  const stage = async (name: string, buffer: ArrayBuffer) => {
    const isIFC = /\.ifc$/i.test(name);
    if (isIFC) {
      const { convertIFC } = await import("../../../packages/scene-core/ifc");
      buffer = await convertIFC(buffer, name, (n) =>
        setBusy(`Importando IFC · ${n}%`),
      );
    }
    if (buffer.byteLength > 200 * 1024 * 1024)
      throw Error("Límite: 200 MB por archivo");
    const loaded = await loadGLB(buffer);
    try {
      const hash = await storeAsset(buffer);
      const nodes = importNodes(loaded.root, hash);
      bindSource(nodes, name);
      setImportUnits("m");
      setImportUp("Y");
      setStaged({
        name,
        hash,
        nodes,
        bytes: buffer.byteLength,
        warnings: [
          ...loaded.warnings,
          ...(isIFC
            ? [
                "IFC importado como geometría en metros con identificadores de origen. Las relaciones BIM y los parámetros constructivos no son editables como IFC.",
              ]
            : []),
        ],
      });
      setDialog("import");
    } finally {
      disposeSource(loaded.root);
    }
  };
  type ModelImport = {
    name: string;
    data?: string;
    json?: JSONDocument["json"];
    resources?: Record<string, string>;
  };
  const stageImport = async (item: ModelImport) => {
    const bytes = item.data
      ? unbase64(item.data)
      : await packGLTF(
          item.json!,
          Object.fromEntries(
            Object.entries(item.resources ?? {}).map(([key, data]) => [
              key,
              new Uint8Array(unbase64(data)),
            ]),
          ),
        );
    await stage(item.name, bytes);
  };
  const dropImport = useRef<() => void>(() => {});
  dropImport.current = () => {
    if (busy || videoActive || dialog) {
      setNotice("Termina la acción actual y vuelve a soltar el archivo.");
      return;
    }
    void run("Leyendo archivo…", async () => {
      const item = await invoke<ModelImport>("consume_drop");
      await stageImport(item);
    });
  };
  useEffect(() => {
    if (!native) return;
    const listeners = [
      listen("atelier-file-drop", () => dropImport.current()),
      listen<string>("atelier-drop-error", (e) => setError(e.payload)),
    ];
    return () => {
      listeners.forEach((p) => void p.then((off) => off()));
    };
  }, []);
  const choose = async () => {
    if (native) {
      const item = await invoke<{
        name: string;
        data?: string;
        json?: JSONDocument["json"];
        resources?: Record<string, string>;
      } | null>("choose_import");
      if (item) {
        const bytes = item.data
          ? unbase64(item.data)
          : await packGLTF(
              item.json!,
              Object.fromEntries(
                Object.entries(item.resources ?? {}).map(([key, data]) => [
                  key,
                  new Uint8Array(unbase64(data)),
                ]),
              ),
            );
        await stage(item.name, bytes);
      }
    } else fileRef.current?.click();
  };
  const confirmImport = async () => {
    if (!staged) return;
    const d = doc ?? newProject();
    const imported = structuredClone(staged.nodes);
    const unitScale = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 }[
      importUnits
    ];
    for (const root of imported.filter((n) => !n.parentId)) {
      const conversion = new Matrix4().makeScale(
        unitScale,
        unitScale,
        unitScale,
      );
      if (importUp === "Z")
        conversion.premultiply(new Matrix4().makeRotationX(-Math.PI / 2));
      root.matrix = conversion
        .multiply(new Matrix4().fromArray(root.matrix))
        .toArray();
      if (root.sourceBinding) {
        root.sourceBinding.units = importUnits;
        root.sourceBinding.up = importUp;
      }
    }
    if (importMode === "scene" || importMode === "both") {
      for (const root of imported.filter((n) => !n.parentId)) {
        root.collisionMode = "surface";
        root.walkable = true;
      }
    }
    if (importMode === "furniture" && activeRoom) {
      for (const node of imported.filter((n) => !n.parentId))
        node.parentId = activeRoom.id;
      setExpanded((e) => ({ ...e, [activeRoom.id]: true }));
    }
    const next = {
      ...d,
      nodes: [...d.nodes, ...imported],
      resources: {
        ...d.resources,
        [staged.hash]: { name: staged.name, bytes: staged.bytes },
      },
    };
    if (importMode !== "library") {
      if (doc) state.commit((d) => Object.assign(d, next));
      else openDoc(next);
      const scene = await buildScene(next, cache);
      const cam = fitCamera(scene.group);
      scene.dispose();
      setCamera(cam);
      cameraRef.current = cam;
      state.commit((d) => {
        d.camera = cam;
      });
      setPage("editor");
    }
    if (importMode === "library" || importMode === "both") {
      await saveLibrary({
        id: crypto.randomUUID(),
        revision: crypto.randomUUID(),
        name: staged.name,
        scope: { kind: "all-projects" },
        nodes: imported,
        resources: {
          [staged.hash]: { name: staged.name, bytes: staged.bytes },
        },
        thumbnail: `data:image/png;base64,${base64(await renderImage({ ...next, nodes: imported }, 320, 220))}`,
        category: "Escenas",
        tags: ["Importado"],
        favorite: false,
      });
      await refresh();
    }
    setStaged(null);
    setDialog(null);
    setNotice(
      "Importación completada. Revisa la jerarquía para confirmar los modelos reutilizables.",
    );
  };
  const demo = async () => {
    await makeNew();
    const r = await fetch("./demo/salon.glb");
    if (!r.ok) throw Error("Falta el GLB demo");
    await stage("Salón Serena.glb", await r.arrayBuffer());
  };
  const updateNode = (id: string, edit: (n: SceneNode) => void) =>
    state.commit((d) => {
      const n = d.nodes.find((n) => n.id === id);
      if (n) edit(n);
    });
  const placementValidator = useMemo(
    () => (doc && built ? createPlacementValidator(doc, built.map) : null),
    [doc, built],
  );
  const checkPlacement = (matrices: Record<string, number[]>) => {
    if (placementLimits) placementValidator?.(matrices);
  };
  const insertionValidator = useMemo(() => {
    if (!doc || !built || !pending || !placementLimits) return undefined;
    const nodes = structuredClone(pending.nodes),
      root = nodes.find((n) => n.id === pending.rootId)!;
    root.parentId = activeRoom?.id ?? null;
    const parentWorld =
      (activeRoom && built.map.get(activeRoom.id)?.matrixWorld.clone()) ||
      new Matrix4();
    const holder = new Object3D();
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(parentWorld);
    const object = pending.built.map.get(root.id)!.clone(true);
    holder.add(object);
    holder.updateMatrixWorld(true);
    const map = new Map(built.map);
    map.set(root.id, object);
    const validate = createPlacementValidator(
      { ...doc, nodes: [...doc.nodes, ...nodes] },
      map,
    );
    const inverse = parentWorld.clone().invert();
    return (matrix: number[]) =>
      validate(
        {
          [root.id]: inverse
            .clone()
            .multiply(new Matrix4().fromArray(matrix))
            .toArray(),
        },
        true,
      );
  }, [
    doc,
    built,
    pending?.built,
    pending?.nodes,
    pending?.rootId,
    activeRoom?.id,
    placementLimits,
  ]);
  const transform = (id: string, matrix: number[]) =>
    transforms({ [id]: matrix });
  const transforms = (matrices: Record<string, number[]>) => {
    checkPlacement(matrices);
    state.commit((d) => {
      for (const n of d.nodes)
        if (
          matrices[n.id] &&
          !transformLocked(d.nodes, n.id) &&
          matrices[n.id].some((v, i) => Math.abs(v - n.matrix[i]) > 1e-9)
        )
          n.matrix = matrices[n.id];
    });
  };
  const transformTogether = (delta: Matrix4) => {
    if (selectionLocked || !selectedObjects.length || compare) return;
    const transaction = new TransformSession(selectedObjects, new Matrix4());
    try {
      if (transaction.preview(delta)) transforms(transaction.result());
    } finally {
      transaction.restore();
    }
  };
  const dims = object ? localDimensions(object) : new Vector3();
  const physicalScale = object
    ? new Vector3().setFromMatrixScale(object.matrixWorld)
    : new Vector3(1, 1, 1);
  const matrix = selected
    ? new Matrix4().fromArray(selected.matrix)
    : new Matrix4();
  const pos = new Vector3(),
    rot = new Quaternion(),
    scale = new Vector3();
  matrix.decompose(pos, rot, scale);
  const euler = new Euler().setFromQuaternion(rot);
  const shear = hasShear(matrix);
  const editTransform = (
    part: "position" | "rotation" | "scale",
    axis: number,
    value: number,
  ) => {
    if (!selected || shear) return;
    const p = pos.clone(),
      q = rot.clone(),
      s = scale.clone();
    if (part === "position") p.setComponent(axis, value);
    if (part === "rotation") {
      const r = new Euler().setFromQuaternion(q);
      if (axis === 0) r.x = (value * Math.PI) / 180;
      if (axis === 1) r.y = (value * Math.PI) / 180;
      if (axis === 2) r.z = (value * Math.PI) / 180;
      q.setFromEuler(r);
    }
    if (part === "scale") {
      if (selected.roomConfig)
        throw Error(
          "Edita ancho, fondo y altura con «Editar medidas de estancia».",
        );
      if (value <= 0 || value > 100)
        throw Error("Escala permitida: mayor que 0 y hasta 100");
      const signed = value * Math.sign(s.getComponent(axis));
      if (proportions && !selected.wallConfig)
        s.multiplyScalar(signed / s.getComponent(axis));
      else s.setComponent(axis, signed);
      if (selected.wallConfig && axis === 1)
        p.y += (value - Math.abs(scale.y)) / 2;
    }
    transform(selected.id, new Matrix4().compose(p, q, s).toArray());
  };
  const duplicate = () => {
    if (!doc || !selected) return;
    void run("Duplicando selección…", async () => {
      const roots = new Set(selectedRoots.map((n) => n.id));
      const ids = new Set(
        selectedRoots.flatMap((n) => [...descendants(doc.nodes, n.id)]),
      );
      const mapping = new Map([...ids].map((id) => [id, crypto.randomUUID()]));
      const offset = new TransformSession(selectedObjects, new Matrix4());
      offset.preview(
        new Matrix4().makeTranslation(
          selected.roomConfig ? selected.roomConfig.width + 1 : 0.35,
          0,
          0,
        ),
      );
      const shifted = offset.result();
      offset.restore();
      const copies = doc.nodes
        .filter((n) => ids.has(n.id))
        .map((n) => ({
          ...structuredClone(n),
          id: mapping.get(n.id)!,
          parentId: n.parentId ? (mapping.get(n.parentId) ?? n.parentId) : null,
          name: roots.has(n.id) ? `${n.name} · copia` : n.name,
          matrix: roots.has(n.id) ? (shifted[n.id] ?? n.matrix) : [...n.matrix],
        }));
      if (placementLimits && !selectedRoots.some((n) => n.roomConfig)) {
        const next = { ...doc, nodes: [...doc.nodes, ...copies] },
          candidate = await buildScene(next, cache),
          size = selectionObject
            ? new Box3().setFromObject(selectionObject).getSize(new Vector3())
            : new Vector3(1, 1, 1);
        let found = false;
        try {
          for (const [x, z] of [
            [0.35, 0],
            [size.x + 0.15, 0],
            [-size.x - 0.15, 0],
            [0, size.z + 0.15],
            [0, -size.z - 0.15],
            ...Array.from({ length: 36 }, (_, i) => [
              Math.cos((i * Math.PI) / 6) * (Math.floor(i / 12) + 1) * 0.8,
              Math.sin((i * Math.PI) / 6) * (Math.floor(i / 12) + 1) * 0.8,
            ]),
          ]) {
            offset.preview(new Matrix4().makeTranslation(x, 0, z));
            const moved = offset.result();
            offset.restore();
            for (const id of roots)
              copies.find((n) => n.id === mapping.get(id))!.matrix = moved[id];
            try {
              validatePlacement(
                next,
                candidate.map,
                Object.fromEntries(
                  copies
                    .filter((n) =>
                      [...roots].some((id) => mapping.get(id) === n.id),
                    )
                    .map((n) => [n.id, n.matrix]),
                ),
                true,
              );
              found = true;
              break;
            } catch {
              /* Try another nearby free position. */
            }
          }
          if (!found)
            throw Error(
              "No se encontró un hueco cercano para la copia. Libera espacio o elige otra ubicación.",
            );
        } finally {
          candidate.dispose();
          offset.restore();
        }
      }
      state.commit((d) => {
        duplicateNodes(
          d,
          [...roots],
          Object.fromEntries(
            [...roots].map((id) => [
              id,
              copies.find((n) => n.id === mapping.get(id))!.matrix,
            ]),
          ),
          mapping,
        );
      });
      state.selectMany([...roots].map((id) => mapping.get(id)!));
    });
  };
  const removeSelection = () => {
    if (!doc || !selected) return;
    state.commit((d) => removeNodes(d, state.selection));
    state.select(null);
    setIsolated(null);
  };
  const register = async () => {
    if (!selected || !doc || !built) return;
    const ids = new Set(
      selectedRoots.flatMap((n) => [...descendants(doc.nodes, n.id)]),
    );
    const nodes = structuredClone(doc.nodes.filter((n) => ids.has(n.id)));
    for (const selectedRoot of selectedRoots) {
      const root = nodes.find((n) => n.id === selectedRoot.id)!;
      root.parentId = null;
      root.matrix = built.map.get(root.id)!.matrixWorld.toArray();
    }
    const resources = Object.fromEntries(
      [...new Set(nodes.map((n) => n.asset))].map((h) => [h, doc.resources[h]]),
    );
    const sub = {
      ...doc,
      nodes,
      resources,
      options: [],
      snapshots: [],
      selections: {},
    };
    const group = await buildScene(sub, cache);
    sub.camera = fitCamera(group.group);
    group.dispose();
    const scopeValue: LibraryScope =
      scope === "single-project"
        ? { kind: "single-project", projectId: doc.id }
        : scope === "selected-projects"
          ? {
              kind: "selected-projects",
              projectIds: scopeProjects.length ? scopeProjects : [doc.id],
            }
          : { kind: "all-projects" };
    await saveLibrary({
      id: crypto.randomUUID(),
      revision: crypto.randomUUID(),
      name: libName || selected.name,
      scope: scopeValue,
      nodes,
      resources,
      category,
      tags: [],
      favorite: false,
      thumbnail: `data:image/png;base64,${base64(await renderImage(sub, 320, 220))}`,
    });
    await refresh();
    setDialog(null);
    setNotice(
      "Revisión guardada en la biblioteca. Comparte los archivos originales por hash.",
    );
  };
  const insert = async (asset: LibraryAsset) => {
    if (!doc) return;
    const temp = await buildScene(
      {
        ...newProject(asset.name),
        nodes: asset.nodes,
        resources: asset.resources,
      },
      cache,
    );
    let bytes: ArrayBuffer;
    try {
      const box = new Box3().setFromObject(temp.group),
        center = box.getCenter(new Vector3());
      temp.group.position.set(-center.x, -box.min.y, -center.z);
      temp.group.updateMatrixWorld(true);
      bytes = await exportGLB(temp.group);
    } finally {
      temp.dispose();
    }
    const hash = await storeAsset(bytes),
      loaded = await loadGLB(bytes),
      nodes = importNodes(loaded.root, hash),
      root = nodes.find((n) => !n.parentId)!;
    disposeSource(loaded.root);
    root.name = asset.name;
    bindSource(nodes, asset.name);
    const resources: Project["resources"] = {
      [hash]: {
        name: asset.name,
        bytes: bytes.byteLength,
        credits: Object.values(asset.resources).flatMap((r) => r.credits ?? []),
      },
    };
    const previewBuilt = await buildScene(
      { ...newProject(asset.name), nodes, resources },
      cache,
    );
    setPending({
      item: { name: asset.name },
      nodes,
      rootId: root.id,
      resources,
      built: previewBuilt,
      support: "floor",
      angle: 0,
    });
    setDialog(null);
    setViewMode("scene");
    state.select(null);
    setNotice("Haz clic para colocar el recurso. R gira; Esc cancela.");
  };
  const showPresentation = async () => {
    if (!doc) return;
    const result = await publication(
      { ...doc, camera: cameraRef.current ?? doc.camera },
      cache,
    );
    const pc = new AssetCache(async () => result.bytes);
    setPresentationCache(pc);
    setPresentation(result.manifest);
  };
  const exportWeb = async (external = false) => {
    if (!doc) return;
    if (!native)
      throw Error(
        "La publicación con vista previa está disponible en el ejecutable de escritorio.",
      );
    const frozen = { ...doc, camera: cameraRef.current ?? doc.camera };
    const pub = await publication(frozen, cache, {
      scenarios: publishScenarios,
    });
    const exportCache = new AssetCache(
      async (h) => pub.additionalAssets[h] ?? pub.bytes,
    );
    let arFiles: Record<string, ArrayBuffer> = {};
    let poster: Uint8Array;
    try {
      if (publishAR) {
        const ids = pub.manifest.scene.nodes
          .filter(
            (n) =>
              n.catalogId &&
              !n.surfaceRole &&
              !n.roomConfig &&
              (!n.support || n.support === "floor"),
          )
          .map((n) => n.id);
        if (!ids.length)
          throw Error(
            "La publicación no contiene piezas de catálogo apoyadas en el suelo para AR.",
          );
        const { exportARObjects } =
          await import("../../../packages/export-core/ar");
        const ar = await exportARObjects(pub.manifest.scene, exportCache, ids);
        pub.manifest.ar = ar.models;
        arFiles = ar.files;
      }
      poster = await renderImage(
        pub.manifest.scene,
        1280,
        720,
        false,
        exportCache,
      );
    } finally {
      await exportCache.dispose();
    }
    const result = await invoke<ExportResult>("export_web", {
      manifest: pub.manifest,
      data: base64(pub.bytes),
      poster: base64(poster),
      wrapper: framerWrapper,
      additionalAssets: Object.fromEntries(
        Object.entries(pub.additionalAssets).map(([h, data]) => [
          h,
          base64(data),
        ]),
      ),
      arFiles: Object.fromEntries(
        Object.entries(arFiles).map(([name, data]) => [name, base64(data)]),
      ),
    });
    setOutput(result);
    await recordOutput(result, "web");
    setPreview(await invoke<string>("preview_web", { id: result.id }));
    setExternalPreview(false);
    if (external) {
      await invoke("preview_open_browser");
      setExternalPreview(true);
    }
    setDialog(null);
    playSound("complete");
  };
  const recordOutput = async (result: ExportResult, kind: string) => {
    if (!native || !doc) return;
    await invoke("output_record", {
      item: {
        exportId: result.id,
        path: result.path,
        projectId: doc.id,
        name: `${kind === "glb" ? (selected?.name ?? doc.name) : doc.name} · ${kind.toUpperCase()}`,
        kind,
        room:
          kind === "mp4" && videoSource === "sequence"
            ? "Secuencia de estancias"
            : (activeRoom?.name ?? "Escena completa"),
        created: new Date().toISOString(),
      },
    });
  };
  const exportSelection = async () => {
    if (!built || !selected)
      throw Error("Selecciona un objeto en la jerarquía");
    const group = extractWorld(built.group, new Set(state.selection));
    const bytes = await exportGLB(group);
    const loaded = await loadGLB(bytes);
    disposeSource(loaded.root);
    const result = await saveOutput("glb", bytes);
    setOutput(result);
    await recordOutput(result, "glb");
    setNotice("GLB independiente exportado y vuelto a cargar.");
    playSound("complete");
  };
  const exportImage = async () => {
    if (!doc) return;
    const [w, h] = resolution.split("x").map(Number);
    const result = await saveOutput(
      "png",
      await renderImage(
        { ...doc, camera: cameraRef.current ?? doc.camera },
        w,
        h,
        transparent,
      ),
    );
    setOutput(result);
    await recordOutput(result, "png");
    setNotice("PNG renderizado a la resolución de salida.");
    playSound("complete");
  };
  const optionCreate = () => {
    if (!selected) return;
    if (optionType === "model") {
      const alternate = doc?.nodes.find((n) => n.id === alternativeId);
      const originalObject = built?.map.get(selected.id);
      const alternateObject = built?.map.get(alternativeId);
      if (!doc || !alternate || !originalObject || !alternateObject) {
        setError(
          "Elige un modelo alternativo de la escena. Puedes insertarlo antes desde la biblioteca.",
        );
        return;
      }
      if (
        descendants(doc.nodes, selected.id).has(alternativeId) ||
        descendants(doc.nodes, alternativeId).has(selected.id)
      ) {
        setError(
          "Los modelos alternativos deben ser subárboles independientes.",
        );
        return;
      }
      const boxA = new Box3().setFromObject(originalObject),
        boxB = new Box3().setFromObject(alternateObject);
      const anchorA = boxA.getCenter(new Vector3());
      anchorA.y = boxA.min.y;
      const anchorB = boxB.getCenter(new Vector3());
      anchorB.y = boxB.min.y;
      const delta = anchorA.sub(anchorB);
      const world = new Matrix4()
        .makeTranslation(delta.x, delta.y, delta.z)
        .multiply(alternateObject.matrixWorld);
      const local = alternateObject.parent
        ? alternateObject.parent.matrixWorld.clone().invert().multiply(world)
        : world;
      state.commit((d) => {
        d.nodes.find((n) => n.id === alternate.id)!.matrix = local.toArray();
        d.nodes.find((n) => n.id === alternate.id)!.visible = false;
        const id = crypto.randomUUID();
        d.options.push({
          id,
          label: optionName,
          nodeId: selected.id,
          slot: 0,
          kind: "model",
          published: true,
          initial: "original",
          values: [
            {
              id: "original",
              label: selected.name,
              showNodes: [selected.id],
              hideNodes: [alternate.id],
            },
            {
              id: "alternate",
              label: alternate.name,
              showNodes: [alternate.id],
              hideNodes: [selected.id],
            },
          ],
        });
        d.selections[id] = "original";
      });
      setDialog(null);
      return;
    }
    const values =
      optionType === "visibility"
        ? [
            { id: "visible", label: "Mostrar", visible: true },
            { id: "hidden", label: "Ocultar", visible: false },
          ]
        : optionColors.map((color, i) => ({
            id: `v${i}`,
            label: optionLabels[i] || `Acabado ${i + 1}`,
            color,
            ...(optionType === "material"
              ? { roughness: [0.85, 0.4, 0.18][i], metalness: [0, 0, 0.7][i] }
              : {}),
          }));
    state.commit((d) => {
      const id = crypto.randomUUID();
      d.options.push({
        id,
        label: optionName,
        nodeId: selected.id,
        slot,
        kind: optionType,
        values,
        initial: values[0].id,
        published: true,
      });
      d.selections[id] = values[0].id;
    });
    setDialog(null);
  };
  const addRoom = async () => {
    if (roomEditId) {
      state.commit((d) => configureRoom(d.nodes, roomEditId, room));
      state.select(roomEditId);
    } else {
      const part = await roomNodes(room);
      const root = part.nodes.find((n) => n.id === part.rootId)!;
      root.name = `Estancia ${rooms.length + 1}`;
      if (built && doc?.nodes.length) {
        const box = new Box3().setFromObject(built.group);
        root.matrix = new Matrix4()
          .makeTranslation(box.max.x + room.width / 2 + 1, 0, 0)
          .toArray();
      }
      setActiveRoomId(part.rootId);
      frameRoom.current = part.rootId;
      state.commit((d) => {
        d.nodes.push(...part.nodes);
        Object.assign(d.resources, part.resources);
      });
      state.select(part.rootId);
    }
    setViewMode("scene");
    setDialog(null);
    playSound("place");
  };
  const createTemplate = async (template: RoomTemplate) => {
    if (doc && doc !== state.saved) await save();
    setTemplateProgress({ done: 0, total: template.items.length });
    const next = await makeTemplate(template, (done, total) =>
      setTemplateProgress({ done, total }),
    );
    await saveProject(next);
    openDoc(next);
    setViewMode("scene");
    setDialog(null);
    setTemplateProgress({ done: 0, total: 0 });
    playSound("complete");
  };
  const preparePlacement = async (item: CatalogItem) => {
    if (!doc) return;
    const part = await catalogNodes(item),
      previewDoc = {
        ...newProject(item.name),
        nodes: part.nodes,
        resources: part.resources,
      };
    const previewBuilt = await buildScene(previewDoc, cache);
    setPending({
      ...part,
      item,
      built: previewBuilt,
      support: item.mount,
      angle: 0,
    });
    setDrawWall(false);
    setDialog(null);
    setViewMode("scene");
    state.select(null);
    setNotice("Haz clic para colocar. R gira 90°. Esc cancela.");
  };
  const commitPlacement = async (matrix: number[]) => {
    if (!pending || !doc) return;
    const nodes = structuredClone(pending.nodes);
    const root = nodes.find((n) => n.id === pending.rootId)!;
    root.matrix = matrix;
    root.support = pending.support;
    if (activeRoom) {
      root.parentId = activeRoom.id;
      const parent = built?.map.get(activeRoom.id);
      if (parent)
        root.matrix = new Matrix4()
          .copy(parent.matrixWorld)
          .invert()
          .multiply(new Matrix4().fromArray(matrix))
          .toArray();
      setExpanded((e) => ({ ...e, [activeRoom.id]: true }));
    }
    if (placementLimits) {
      const next = {
          ...doc,
          nodes: [...doc.nodes, ...nodes],
          resources: { ...doc.resources, ...pending.resources },
        },
        candidate = await buildScene(next, cache);
      try {
        validatePlacement(
          next,
          candidate.map,
          { [root.id]: root.matrix },
          true,
        );
      } finally {
        candidate.dispose();
      }
    }
    state.commit((d) => {
      d.nodes.push(...nodes);
      Object.assign(d.resources, pending.resources);
    });
    state.select(pending.rootId);
    setPending(null);
    setNotice("Modelo colocado.");
    playSound("place");
  };
  const replacePart = async (
    nodes: SceneNode[],
    resources: Project["resources"],
  ) => {
    if (!doc || !replaceId) return;
    const old = doc.nodes.find((n) => n.id === replaceId);
    if (!old) return;
    const roots = nodes.filter((n) => !n.parentId);
    if (roots.length !== 1)
      throw Error(
        "Para sustituir, guarda la selección como una única pieza o grupo.",
      );
    const next = structuredClone(doc),
      children = [...descendants(next.nodes, old.id)].filter(
        (id) => id !== old.id,
      );
    removeNodes(next, children);
    next.nodes = next.nodes.filter((n) => n.id !== old.id);
    next.options = next.options.filter((o) => o.nodeId !== old.id);
    next.selections = Object.fromEntries(
      Object.entries(next.selections).filter(([id]) =>
        next.options.some((o) => o.id === id),
      ),
    );
    const mapping = new Map(
      nodes.map((n) => [
        n.id,
        n.id === roots[0].id ? old.id : crypto.randomUUID(),
      ]),
    );
    const p = new Vector3(),
      q = new Quaternion(),
      s = new Vector3(),
      newScale = new Vector3().setFromMatrixScale(
        new Matrix4().fromArray(roots[0].matrix),
      );
    new Matrix4().fromArray(old.matrix).decompose(p, q, s);
    const replaced = nodes.map((n) => ({
      ...structuredClone(n),
      id: mapping.get(n.id)!,
      parentId: n.parentId ? mapping.get(n.parentId)! : old.parentId,
      ...(!n.parentId
        ? {
            matrix: new Matrix4().compose(p, q, newScale).toArray(),
            visible: old.visible,
            published: old.published,
          }
        : {}),
    }));
    next.nodes.push(...replaced);
    Object.assign(next.resources, resources);
    if (placementLimits) {
      const candidate = await buildScene(next, cache);
      try {
        validatePlacement(
          next,
          candidate.map,
          { [old.id]: replaced.find((n) => n.id === old.id)!.matrix },
          true,
        );
      } finally {
        candidate.dispose();
      }
    }
    state.commit((d) => Object.assign(d, next));
    selectNode(old.id);
    setDialog(null);
    setNotice(
      "Pieza sustituida. Conserva posición y giro; usa las dimensiones del nuevo modelo. Puedes deshacer.",
    );
  };
  const useCatalogItem = async (item: CatalogItem) => {
    if (replaceId) {
      const part = await catalogNodes(item);
      await replacePart(part.nodes, part.resources);
    } else await preparePlacement(item);
  };
  const useCatalogKey = (key: string) => {
    if (key.startsWith("builtin:")) {
      const item = catalogItems.find((i) => i.id === key.slice(8));
      if (item) void run("Preparando pieza…", () => useCatalogItem(item));
    } else {
      const a = library.find((a) => a.id === key.slice(8));
      if (a)
        void run("Preparando recurso…", async () => {
          if (replaceId) await replacePart(a.nodes, a.resources);
          else {
            await insert(a);
            setDialog(null);
          }
        });
    }
  };
  const finishWall = (a: Vector3, b: Vector3) => {
    void run("Creando pared…", async () => {
      const part = await roomNodes(defaultRoom),
        wall = part.nodes.find((n) => n.surfaceRole === "north")!;
      wall.name = "Pared";
      wall.parentId = null;
      wall.surfaceRole = "wall";
      wall.locked = false;
      wall.matrix = wallMatrix(a, b, room.height, room.thickness).toArray();
      wall.wallConfig = {
        length: a.distanceTo(b),
        height: room.height,
        thickness: room.thickness,
      };
      if (activeRoom) {
        wall.parentId = activeRoom.id;
        const parent = built?.map.get(activeRoom.id);
        if (parent)
          wall.matrix = new Matrix4()
            .copy(parent.matrixWorld)
            .invert()
            .multiply(new Matrix4().fromArray(wall.matrix))
            .toArray();
      }
      state.commit((d) => {
        d.nodes.push(wall);
        Object.assign(d.resources, part.resources);
      });
      state.select(wall.id);
      setDrawWall(false);
      playSound("place");
    });
  };
  const snapshot = () => {
    if (!doc) return;
    state.commit((d) => {
      d.snapshots.push(
        captureScenario(
          { ...d, camera: cameraRef.current ?? d.camera },
          `Propuesta ${String.fromCharCode(65 + d.snapshots.length)}`,
        ),
      );
    });
  };
  const compareDoc =
    compare && doc ? doc.snapshots.find((s) => s.id === compare) : undefined;
  const displayed = useMemo(
    () => (compareDoc && doc ? scenarioDocument(doc, compareDoc) : doc),
    [doc, compareDoc],
  );
  const dirty = doc && (doc !== state.saved || cameraDirty);
  const openFilm = () => {
    if (doc && !doc.film?.shots.length)
      state.commit((d) => {
        d.film = { ...d.film, shots: [makeShot(activeRoom?.id ?? null)] };
      });
    setDialog("film");
  };
  const finishRename = () => {
    if (renaming?.value.trim())
      updateNode(renaming.id, (n) => {
        n.name = renaming.value.trim().slice(0, 160);
      });
    setRenaming(null);
  };
  const moveToRoom = async (id: string, roomId: string) => {
    if (!doc || !built || id === roomId) return;
    const source = doc.nodes.find((n) => n.id === id),
      room = doc.nodes.find((n) => n.id === roomId);
    if (
      !source ||
      !room?.roomConfig ||
      source.roomConfig ||
      source.surfaceRole ||
      transformLocked(doc.nodes, id) ||
      transformLocked(doc.nodes, roomId)
    )
      throw Error(
        "Selecciona una pieza desbloqueada y una estancia disponible",
      );
    if (source.parentId === roomId) return;
    const next = structuredClone(doc),
      node = next.nodes.find((n) => n.id === id)!;
    const object = built.map.get(id)!,
      parent = built.map.get(roomId)!;
    node.parentId = roomId;
    const matrix = parent.matrixWorld
      .clone()
      .invert()
      .multiply(object.matrixWorld);
    const bounds = new Box3().setFromObject(object),
      offset = object.getWorldPosition(new Vector3()).y - bounds.min.y;
    matrix.setPosition(0, offset, 0);
    node.matrix = matrix.toArray();
    const candidate = await buildScene(next, cache);
    let found = false;
    try {
      for (const [x, z] of [
        [0, 0],
        ...Array.from({ length: 80 }, (_, i) => [
          Math.cos((i * Math.PI) / 8) * (0.35 + Math.floor(i / 16) * 0.4),
          Math.sin((i * Math.PI) / 8) * (0.35 + Math.floor(i / 16) * 0.4),
        ]),
      ]) {
        node.matrix[12] = x;
        node.matrix[14] = z;
        try {
          if (placementLimits)
            validatePlacement(next, candidate.map, { [id]: node.matrix }, true);
          found = true;
          break;
        } catch {
          /* Search nearby unoccupied positions. */
        }
      }
      if (!found)
        throw Error(
          "No hay un hueco libre para esta pieza en la estancia. Revisa sus medidas y el espacio disponible.",
        );
      state.commit((d) => {
        const n = d.nodes.find((n) => n.id === id)!;
        n.parentId = roomId;
        n.matrix = [...node.matrix];
      });
      setActiveRoomId(roomId);
      setExpanded((e) => ({ ...e, [roomId]: true }));
      state.select(id);
    } finally {
      candidate.dispose();
    }
  };
  const sceneInspector = () =>
    doc && (
      <SceneInspector
        cache={cache}
        map={built?.map}
        selectMany={state.selectMany}
        doc={doc}
        room={activeRoom}
        rooms={rooms}
        surfaces={roomSurfaces}
        selection={state.selection}
        commit={state.commit}
        select={(id) => {
          setActiveRoomId(id);
          selectTreeNode(id);
        }}
        selectSurface={(id) => {
          state.select(id);
          setSlot(0);
        }}
        catalog={() => setDialog("catalog")}
        importModel={() => void run("Importando…", choose)}
        rename={() => {
          if (activeRoom) {
            state.select(activeRoom.id);
            setRenaming({ id: activeRoom.id, value: activeRoom.name });
          }
        }}
        frame={() => {
          if (activeRoom) {
            state.select(activeRoom.id);
            const obj = built?.map.get(activeRoom.id);
            if (obj) setCamera(fitCamera(obj));
          }
        }}
        drawWall={() => {
          setDrawWall(true);
          if (activeRoom?.roomConfig) setRoom(activeRoom.roomConfig);
          setPending(null);
          setViewMode("plan");
          state.select(null);
        }}
        newRoom={() => {
          setRoomEditId(null);
          setRoom(defaultRoom);
          setDialog("room");
        }}
        walk={() => setViewMode("walk")}
        more={() => {
          if (activeRoom) {
            state.select(activeRoom.id);
            setContextMenu({ x: window.innerWidth - rightWidth - 10, y: 220 });
          }
        }}
      />
    );
  const themeControl = (
    <>
      <select
        aria-label="Tema"
        value={theme}
        onChange={(e) => setTheme(e.target.value)}
      >
        <option value="system">Sistema</option>
        <option value="light">Claro</option>
        <option value="dark">Oscuro</option>
      </select>
      <div className="accent-settings">
        <strong>Color de acento</strong>
        <div className="accent-swatches">
          {accents.map((a) => (
            <button
              key={a.name}
              aria-label={`Acento ${a.name}`}
              title={a.name}
              aria-pressed={accent === a.color}
              style={{ background: a.color }}
              onClick={() => setAccent(a.color)}
            />
          ))}
        </div>
        <label>
          Personalizado
          <input
            aria-label="Color de acento personalizado"
            type="color"
            value={accent}
            onChange={(e) => setAccent(e.target.value)}
          />
        </label>
        <small>El tono se adapta al tema para mantener el contraste.</small>
      </div>
      <label className="scale-setting">
        Escala de interfaz
        <select
          aria-label="Escala de interfaz"
          value={uiScale}
          onChange={(e) => setUiScale(e.target.value)}
        >
          <option value="auto">Automática · {autoScale}%</option>
          {["90", "100", "110", "125", "150", "175"].map((v) => (
            <option key={v} value={v}>
              {v}%
            </option>
          ))}
        </select>
        <small>
          Ajusta texto, controles y espacios. Windows conserva su escala de
          pantalla.
        </small>
      </label>
    </>
  );
  const actionList: EditorAction[] = [
    {
      id: "new",
      label: "Nuevo proyecto",
      group: "Proyecto",
      run: () => run("Creando…", makeNew),
    },
    {
      id: "save",
      label: "Guardar proyecto",
      group: "Proyecto",
      shortcut: shortcuts.save,
      disabled: !doc,
      run: () => run("Guardando…", save),
    },
    {
      id: "import",
      label: "Importar modelo GLB / glTF / IFC",
      group: "Añadir",
      disabled: !doc,
      run: () => run("Importando…", choose),
    },
    {
      id: "room",
      label: "Nueva estancia",
      group: "Añadir",
      disabled: !doc,
      run: () => {
        setRoomEditId(null);
        setRoom(defaultRoom);
        setDialog("room");
      },
    },
    {
      id: "catalog",
      label: "Añadir mueble del catálogo",
      group: "Añadir",
      disabled: !doc,
      run: () => {
        setReplaceId(null);
        setDialog("catalog");
      },
    },
    {
      id: "plan",
      label: "Crear espacios desde un plano",
      group: "Añadir",
      disabled: !doc,
      run: () => setDialog("plan-import"),
    },
    {
      id: "undo",
      label: "Deshacer",
      group: "Edición",
      shortcut: shortcuts.undo,
      disabled: !state.past.length || !!compare,
      run: state.undo,
    },
    {
      id: "redo",
      label: "Rehacer",
      group: "Edición",
      shortcut: shortcuts.redo,
      disabled: !state.future.length || !!compare,
      run: state.redo,
    },
    {
      id: "duplicate",
      label: "Duplicar selección",
      group: "Edición",
      shortcut: shortcuts.duplicate,
      disabled: !selected || !!compare,
      run: duplicate,
    },
    {
      id: "precision",
      label: "Medir y seccionar",
      group: "Vista",
      disabled: !doc,
      run: () => setDialog("precision"),
    },
    {
      id: "walk",
      label: "Entrar o salir de Recorrer",
      group: "Vista",
      shortcut: shortcuts.walk,
      disabled: !doc,
      run: () => setViewMode((v) => (v === "walk" ? "scene" : "walk")),
    },
    {
      id: "frame",
      label: "Centrar selección",
      group: "Vista",
      shortcut: shortcuts.frame,
      disabled: !selected,
      run: () => navigationRef.current?.frame?.(state.selection),
    },
    {
      id: "hierarchy",
      label: "Mostrar u ocultar el árbol",
      group: "Interfaz",
      shortcut: shortcuts.hierarchy,
      run: () => setHierarchyOpen((v) => !v),
    },
    {
      id: "budget",
      label: "Presupuesto PDF",
      group: "Exportar",
      disabled: !doc,
      run: () => setDialog("budget"),
    },
    {
      id: "film",
      label: "Editar secuencia de vídeo",
      group: "Exportar",
      disabled: !doc,
      run: openFilm,
    },
    {
      id: "export",
      label: "Exportar proyecto",
      group: "Exportar",
      disabled: !doc,
      run: () => setDialog("export"),
    },
    {
      id: "outputs",
      label: "Historial de exportaciones",
      group: "Archivos",
      run: () => setDialog("outputs"),
    },
    {
      id: "recovery",
      label: "Recuperar un proyecto",
      group: "Archivos",
      run: () => setDialog("recovery"),
    },
    {
      id: "catalogs",
      label: "Gestionar catálogos",
      group: "Recursos",
      run: () => setDialog("catalog-manager"),
    },
    {
      id: "settings",
      label: "Configuración",
      group: "Interfaz",
      run: () => setDialog("settings"),
    },
    {
      id: "help",
      label: "Atajos y navegación",
      group: "Interfaz",
      shortcut: shortcuts.help,
      run: () => setDialog("shortcuts"),
    },
  ].map((a) => ({ ...a, disabled: a.disabled || !!busy || videoActive }));
  useCommandAPI(actionList);
  useAutomationAPI(built);
  useEffect(() => {
    localStorage.setItem("atelier-tree-open", String(hierarchyOpen));
  }, [hierarchyOpen]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || busy || videoActive) return;
      if (matches(e, "palette", shortcuts)) {
        e.preventDefault();
        setDialog((d) => (d === "palette" ? null : "palette"));
      } else if (matches(e, "hierarchy", shortcuts)) {
        e.preventDefault();
        setHierarchyOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [shortcuts, busy, videoActive]);
  return (
    <>
      <GuidedTutorial
        request={tutorialRequest}
        doc={doc}
        saved={state.saved}
        cameraDirty={cameraDirty}
        busy={!!busy}
        blocked={!!dialog || page !== "editor"}
        presenting={!!presentation}
        outputId={output?.id}
        onStart={startTutorial}
        onAction={tutorialAction}
      />
      <input
        ref={fileRef}
        hidden
        type="file"
        accept=".glb,.ifc"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f)
            void run("Analizando modelo…", async () =>
              stage(f.name, await f.arrayBuffer()),
            );
          e.currentTarget.value = "";
        }}
      />
      {page === "home" ? (
        <HomeScreen
          recents={recents}
          busy={!!busy}
          native={native}
          onOpen={(p) =>
            void run("Abriendo…", async () => openDoc(await readProject(p.id)))
          }
          onNew={() => void run("Creando proyecto…", makeNew)}
          onImport={() =>
            void run("Importando…", async () => {
              await makeNew();
              await choose();
            })
          }
          onPortable={() =>
            void run("Abriendo proyecto…", async () => {
              const d = await invoke<unknown>("portable_open");
              if (d) openDoc(validateProject(d));
            })
          }
          onTemplate={(t) =>
            void run(`Preparando ${t.name.toLowerCase()}…`, () =>
              createTemplate(t),
            )
          }
          onDemo={() => void run("Cargando salón demo…", demo)}
          onCatalog={() => setDialog("catalog-manager")}
          onSettings={() => setDialog("settings")}
          onTutorial={() => {
            setDialog(null);
            setTutorialRequest((n) => n + 1);
          }}
          onRename={(project) => {
            setProjectName(project.name);
            setProjectAction({ kind: "rename", project });
          }}
          onDelete={(project) => setProjectAction({ kind: "delete", project })}
          onDuplicate={(p) =>
            void run("Duplicando proyecto…", async () => {
              const copy = await readProject(p.id);
              copy.id = crypto.randomUUID();
              copy.name += " · copia";
              copy.modified = new Date().toISOString();
              await saveProject(copy, p.thumbnail || undefined);
              await refresh();
              setNotice(
                "Proyecto duplicado. La copia tiene sus propias ediciones.",
              );
            })
          }
        />
      ) : (
        doc &&
        displayed && (
          <div className={`editor ${focus ? "focus" : ""}`}>
            <header className="topbar">
              <button
                className="brand compact"
                title="Volver a tus proyectos"
                aria-label="Volver a tus proyectos"
                onClick={() =>
                  void run("Guardando…", async () => {
                    if (dirty) await save();
                    useEditor.setState({
                      document: null,
                      saved: null,
                      past: [],
                      future: [],
                      selection: [],
                      selected: null,
                    });
                    setCameraDirty(false);
                    setPage("home");
                    await refresh();
                  })
                }
              >
                <span className="brand-symbol">
                  <Mark />
                </span>
              </button>
              <div className="project-title">
                <input
                  aria-label="Nombre del proyecto"
                  value={doc.name}
                  onChange={(e) =>
                    state.commit((d) => {
                      d.name = e.target.value || "Mi proyecto";
                    })
                  }
                />
                <small>
                  {dirty ? "Cambios sin guardar" : "Guardado"} ·{" "}
                  {doc.nodes.length} elementos
                </small>
              </div>
              <nav
                className="top-navigation"
                aria-label="Navegación del estudio"
              >
                <button
                  onClick={() => setDialog("settings")}
                  title="Tema, escala y distribución"
                >
                  Configuración
                </button>
                <button
                  aria-label="Biblioteca de modelos"
                  aria-pressed={drawer && !focus}
                  title={`Abrir o cerrar biblioteca · ${shortcutLabel(shortcuts.library)}`}
                  onClick={() => {
                    setFocus(false);
                    setDrawer(!drawer || focus);
                    setResourceTab("library");
                  }}
                >
                  Biblioteca
                </button>
                <button
                  onClick={() => setDialog("shortcuts")}
                  title={`Atajos y navegación · ${shortcutLabel(shortcuts.help)}`}
                >
                  Ayuda
                </button>
              </nav>
              <div className="top-actions">
                <button
                  title={`Deshacer · ${shortcutLabel(shortcuts.undo)}`}
                  disabled={!state.past.length || !!busy}
                  onClick={state.undo}
                >
                  ↶
                </button>
                <button
                  title={`Rehacer · ${shortcutLabel(shortcuts.redo)}`}
                  disabled={!state.future.length || !!busy}
                  onClick={state.redo}
                >
                  ↷
                </button>
                <button
                  disabled={!!busy}
                  onClick={() => void run("Guardando proyecto…", save)}
                >
                  Guardar
                </button>
                <button
                  disabled={!!busy || !doc.nodes.length}
                  onClick={() =>
                    void run("Preparando presentación…", showPresentation)
                  }
                >
                  Presentar
                </button>
                <button
                  className="primary"
                  disabled={!!busy || !doc.nodes.length}
                  onClick={() => {
                    setDialog("export");
                    if (native)
                      void invoke<{ version: string }>("encoder_probe")
                        .then((v) => setEncoder(v.version))
                        .catch((e) => setEncoder(String(e)));
                  }}
                >
                  Exportar ↗
                </button>
              </div>
            </header>
            <div className="ribbon-heading">
              <div
                className="command-tabs"
                role="tablist"
                aria-label="Herramientas del estudio"
              >
                {(["edit", "room", "view", "video"] as const).map((tab, i) => (
                  <button
                    key={tab}
                    role="tab"
                    id={`tab-${tab}`}
                    aria-controls="ribbon-tools"
                    tabIndex={toolTab === tab ? 0 : -1}
                    aria-selected={toolTab === tab}
                    onClick={() => setToolTab(tab)}
                    onKeyDown={(e) => {
                      const tabs = ["edit", "room", "view", "video"] as const;
                      const next =
                        e.key === "ArrowRight"
                          ? (i + 1) % 4
                          : e.key === "ArrowLeft"
                            ? (i + 3) % 4
                            : e.key === "Home"
                              ? 0
                              : e.key === "End"
                                ? 3
                                : -1;
                      if (next >= 0) {
                        e.preventDefault();
                        setToolTab(tabs[next]);
                        document.getElementById(`tab-${tabs[next]}`)?.focus();
                      }
                    }}
                  >
                    {["Edición", "Estancia", "Vistas", "Vídeo"][i]}
                  </button>
                ))}
              </div>
              <div className="ribbon-menus" aria-label="Ajustes de escena">
                <CommandMenu label="Ambiente" title="Ambiente">
                  <div className="environment-settings">
                    <h3>Luz y fondo</h3>
                    <p>
                      Se guardan con el proyecto y se usan al presentar y
                      exportar.
                    </p>
                    <label>
                      Iluminación de estudio
                      <select
                        aria-label="Iluminación de estudio"
                        value={(doc.lighting ?? defaultLighting).exposure}
                        onChange={(e) =>
                          state.commit((d) => {
                            d.lighting = {
                              ...(d.lighting ?? defaultLighting),
                              exposure: Number(e.target.value),
                            };
                          })
                        }
                      >
                        <option value={0.75}>Suave</option>
                        <option value={0.9}>Equilibrada</option>
                        <option value={1.1}>Luminosa</option>
                      </select>
                    </label>
                    <fieldset>
                      <legend>Fondo del estudio</legend>
                      <div className="backdrop-swatches">
                        {[
                          { name: "Automático", color: "auto" },
                          { name: "Salvia", color: "#aeb3ab" },
                          { name: "Arena", color: "#bbb1a2" },
                          { name: "Piedra", color: "#989c9e" },
                          { name: "Grafito", color: "#343c3b" },
                        ].map((b) => (
                          <button
                            key={b.name}
                            aria-label={`Fondo ${b.name}`}
                            aria-pressed={
                              (doc.lighting ?? defaultLighting).background ===
                              b.color
                            }
                            onClick={() =>
                              state.commit((d) => {
                                d.lighting = {
                                  ...(d.lighting ?? defaultLighting),
                                  background: b.color,
                                };
                              })
                            }
                          >
                            <span
                              style={{
                                background:
                                  b.color === "auto"
                                    ? "linear-gradient(135deg,#d9ded9 50%,#626f69 50%)"
                                    : b.color,
                              }}
                            />
                            {b.name}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                </CommandMenu>
                <CommandMenu
                  label={compareDoc ? compareDoc.label : "Propuestas"}
                  title="Propuestas"
                >
                  <div className="proposal-settings">
                    <button onClick={() => setDialog("scenarios")}>
                      Comparar y gestionar escenarios…
                    </button>
                    <button
                      disabled={!selected && !isolated}
                      aria-pressed={!!isolated}
                      onClick={() =>
                        setIsolated(isolated ? null : state.selection)
                      }
                    >
                      {isolated ? "Volver a escena" : "Aislar"}
                    </button>
                    <button
                      onClick={snapshot}
                      disabled={!doc.nodes.length || doc.snapshots.length >= 12}
                    >
                      Guardar propuesta
                    </button>
                    {doc.snapshots.map((s) => (
                      <button
                        key={s.id}
                        aria-pressed={compare === s.id}
                        onClick={() =>
                          setCompare(compare === s.id ? null : s.id)
                        }
                      >
                        {s.label}
                      </button>
                    ))}
                    {compare && (
                      <button onClick={() => setCompare(null)}>Actual</button>
                    )}
                  </div>
                </CommandMenu>
              </div>
            </div>
            {toolTab === "edit" ? (
              <nav
                id="ribbon-tools"
                role="tabpanel"
                aria-labelledby={`tab-${toolTab}`}
                className="toolbar ribbon"
                inert={!!compare || interacting}
              >
                <RibbonGroup title="Insertar">
                  <button
                    onClick={() => void run("Importando…", choose)}
                    disabled={!!busy}
                  >
                    + Importar modelo
                  </button>
                  <CommandMenu
                    label="+ Añadir"
                    title="Añadir a la escena"
                    closeOnAction
                  >
                    <button
                      onClick={() => {
                        setRoomEditId(null);
                        setRoom(defaultRoom);
                        setDialog("room");
                      }}
                    >
                      Estancia con medidas
                    </button>
                    <button onClick={() => setDialog("templates")}>
                      Plantilla amueblada
                    </button>
                    <button onClick={() => setDialog("catalog")}>
                      Mueble del catálogo
                    </button>
                    <button
                      onClick={() => {
                        setDrawWall(true);
                        if (activeRoom?.roomConfig)
                          setRoom(activeRoom.roomConfig);
                        setPending(null);
                        setViewMode("plan");
                        state.select(null);
                      }}
                    >
                      Dibujar pared
                    </button>
                  </CommandMenu>
                  <button onClick={() => setDialog("catalog")}>
                    Catálogo <small>{catalogItems.length}</small>
                  </button>
                </RibbonGroup>
                <RibbonGroup title="Transformar">
                  {(["select", "translate", "rotate", "scale"] as const).map(
                    (m, i) => (
                      <button
                        key={m}
                        title={`${["Seleccionar", "Mover", "Girar", "Tamaño"][i]} · ${shortcutLabel(shortcuts[(["select", "move", "rotate", "scale"] as const)[i]])}`}
                        aria-pressed={state.tool === m}
                        onClick={() => useEditor.setState({ tool: m })}
                      >
                        {["Seleccionar", "Mover", "Girar", "Tamaño"][i]}
                      </button>
                    ),
                  )}
                </RibbonGroup>
                <RibbonGroup title="Precisión">
                  <button
                    disabled={!state.selection.length || selectionLocked}
                    aria-pressed={anchoring}
                    onClick={() => {
                      setAnchoring(!anchoring);
                      setMeasuring(false);
                      setDrawWall(false);
                      setPending(null);
                      setViewMode("scene");
                    }}
                  >
                    Ajustar por puntos
                  </button>
                  {anchoring && (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={anchorNormal}
                        onChange={(e) => setAnchorNormal(e.target.checked)}
                      />
                      Alinear caras
                    </label>
                  )}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={snap}
                      onChange={(e) => setSnap(e.target.checked)}
                    />
                    Ajustar
                  </label>
                  <span
                    className="placement-status"
                    title="Las piezas permanecen dentro de la estancia y no atraviesan los obstáculos."
                  >
                    Límites activos
                  </span>
                </RibbonGroup>
                <RibbonGroup title="Encuadre">
                  <button
                    onClick={() => {
                      navigationRef.current?.frame?.(state.selection);
                    }}
                  >
                    Centrar <kbd>{shortcutLabel(shortcuts.frame)}</kbd>
                  </button>
                  <button onClick={() => setFocus(!focus)}>
                    {focus ? "Mostrar paneles" : "Concentración"}
                  </button>
                </RibbonGroup>
              </nav>
            ) : (
              <nav
                id="ribbon-tools"
                role="tabpanel"
                aria-labelledby={`tab-${toolTab}`}
                className="toolbar contextual-toolbar ribbon"
                inert={!!compare || interacting}
              >
                {toolTab === "room" ? (
                  <>
                    <RibbonGroup title="Construir">
                      <button
                        onClick={() => {
                          setRoomEditId(null);
                          setRoom(defaultRoom);
                          setDialog("room");
                        }}
                      >
                        + Nueva estancia
                      </button>
                      <button
                        onClick={() => {
                          setDialog("templates");
                        }}
                      >
                        Plantillas amuebladas
                      </button>
                      <button
                        disabled={!activeRoom?.roomConfig}
                        onClick={() => {
                          setRoomEditId(activeRoom!.id);
                          setRoom(activeRoom!.roomConfig!);
                          setDialog("room");
                        }}
                      >
                        Medidas y paredes
                      </button>
                      <button
                        onClick={() => {
                          setDrawWall(true);
                          if (activeRoom?.roomConfig)
                            setRoom(activeRoom.roomConfig);
                          setPending(null);
                          setViewMode("plan");
                          state.select(null);
                        }}
                      >
                        Dibujar tabique
                      </button>
                    </RibbonGroup>
                    <RibbonGroup title="Superficies">
                      {["floor", "ceiling", "north"].map((role, i) => (
                        <button
                          key={role}
                          disabled={
                            !roomSurfaces.some((n) => n.surfaceRole === role)
                          }
                          onClick={() => {
                            state.select(
                              roomSurfaces.find((n) => n.surfaceRole === role)!
                                .id,
                            );
                            setInspectorOpen(true);
                            setSlot(0);
                          }}
                        >
                          {["Suelo", "Techo", "Pintura y acabados"][i]}
                        </button>
                      ))}
                    </RibbonGroup>
                  </>
                ) : toolTab === "view" ? (
                  <>
                    <RibbonGroup title="Precisión">
                      <button onClick={() => setDialog("precision")}>
                        Medir y seccionar…
                      </button>
                    </RibbonGroup>
                    <RibbonGroup title="Cámara">
                      <button onClick={() => setViewMode("scene")}>
                        Escena completa
                      </button>
                      <button
                        disabled={!state.selection.length}
                        onClick={() => setViewMode("product")}
                      >
                        {multiple ? "Ver selección" : "Ver mueble"}
                      </button>
                      <button onClick={() => setViewMode("plan")}>
                        Vista superior
                      </button>
                      <button onClick={() => setViewMode("walk")}>
                        Primera persona
                      </button>
                    </RibbonGroup>
                    <RibbonGroup title="Comparar">
                      <button
                        disabled={!doc.nodes.length}
                        onClick={() => setDialog("comparison")}
                      >
                        Comparar modelos
                      </button>
                    </RibbonGroup>
                    <RibbonGroup title="Distribución">
                      <button
                        aria-pressed={showGrid}
                        onClick={() => setShowGrid(!showGrid)}
                      >
                        Cuadrícula
                      </button>
                      <button onClick={() => setInspectorOpen(!inspectorOpen)}>
                        Inspector
                      </button>
                      <button onClick={() => setFocus(!focus)}>
                        Concentración
                      </button>
                    </RibbonGroup>
                  </>
                ) : (
                  <>
                    <RibbonGroup title="Secuencia">
                      <button className="primary" onClick={openFilm}>
                        Secuencia de vídeo…
                      </button>
                      <span>
                        {doc.film?.shots.filter((s) => s.enabled).length ?? 0}{" "}
                        planos ·{" "}
                        {filmDuration(doc.film?.shots ?? []).toFixed(1)} s
                      </span>
                      <button
                        disabled={
                          !selected || (doc.film?.shots.length ?? 0) >= 60
                        }
                        onClick={() => {
                          state.commit((d) => {
                            d.film ??= { shots: [] };
                            d.film.shots.push({
                              ...makeShot(selected!.id, "saved"),
                              camera: structuredClone(
                                cameraRef.current ?? d.camera,
                              ),
                            });
                          });
                          setNotice("Vista añadida a la secuencia.");
                        }}
                      >
                        Guardar esta vista
                      </button>
                    </RibbonGroup>
                    <RibbonGroup title="Salida">
                      <button
                        onClick={() => {
                          setVideoSource(
                            doc.film?.shots.some((s) => s.enabled)
                              ? "sequence"
                              : "orbit",
                          );
                          setDialog("export");
                          if (native)
                            void invoke<{ version: string }>("encoder_probe")
                              .then((r) => setEncoder(r.version))
                              .catch((e) => setEncoder(String(e)));
                        }}
                      >
                        Exportar vídeo…
                      </button>
                    </RibbonGroup>
                  </>
                )}
              </nav>
            )}
            <div className="workspace">
              <nav className="activity-bar" aria-label="Paneles">
                <button
                  title={`Árbol · ${shortcuts.hierarchy}`}
                  aria-label="Mostrar u ocultar el árbol"
                  aria-pressed={hierarchyOpen}
                  onClick={() => setHierarchyOpen((v) => !v)}
                >
                  ▤
                </button>
                <button
                  title="Catálogo"
                  aria-label="Abrir catálogo"
                  onClick={() => setDialog("catalog")}
                >
                  ▦
                </button>
                <button
                  title={`Buscar acciones · ${shortcuts.palette}`}
                  aria-label="Buscar acciones"
                  onClick={() => setDialog("palette")}
                >
                  ⌕
                </button>
                <button
                  title="Exportaciones"
                  aria-label="Ver exportaciones"
                  onClick={() => setDialog("outputs")}
                >
                  ↗
                </button>
              </nav>
              <aside
                className="hierarchy"
                style={{
                  width: leftWidth,
                  display: hierarchyOpen ? undefined : "none",
                }}
              >
                <div className="panel-heading">
                  <button
                    className="scene-root"
                    aria-pressed={sceneContext}
                    onClick={() => {
                      state.select(null);
                      setInspectorOpen(true);
                    }}
                  >
                    <h2>Estancias</h2>
                  </button>
                  <span>{rooms.length}</span>
                  <CommandMenu
                    label="+"
                    title="Añadir al proyecto"
                    closeOnAction
                  >
                    <strong>
                      {activeRoom
                        ? `Añadir a ${activeRoom.name}`
                        : "Añadir al proyecto"}
                    </strong>
                    <button
                      onClick={() => {
                        setReplaceId(null);
                        setDialog("catalog");
                      }}
                    >
                      Mueble del catálogo…
                    </button>
                    <button
                      onClick={() => {
                        setDrawer(true);
                        setDialog(null);
                      }}
                    >
                      Recurso de mi biblioteca
                    </button>
                    <button
                      onClick={() => {
                        setImportMode(activeRoom ? "furniture" : "scene");
                        void run("Importando…", choose);
                      }}
                    >
                      Importar modelo GLB / glTF / IFC…
                    </button>
                    <hr />
                    <button
                      onClick={() => {
                        setRoomEditId(null);
                        setRoom(defaultRoom);
                        setDialog("room");
                      }}
                    >
                      Nueva estancia…
                    </button>
                    <button onClick={() => setDialog("plan-import")}>
                      Crear espacios desde un plano…
                    </button>
                  </CommandMenu>
                </div>
                <div className="tree" role="tree" aria-label="Jerarquía">
                  {doc.nodes.length ? (
                    <SceneTree
                      doc={doc}
                      rooms={rooms}
                      hidden={hiddenArchitecture}
                      selection={state.selection}
                      expanded={expanded}
                      expand={(id, open) =>
                        setExpanded((e) => ({ ...e, [id]: open }))
                      }
                      renaming={renaming}
                      rename={setRenaming}
                      finishRename={finishRename}
                      select={selectTreeNode}
                      context={context}
                      disabled={!!busy || !!compare}
                      toggle={(id, key) =>
                        updateNode(id, (n) => {
                          n[key] = !n[key];
                        })
                      }
                      add={(id, kind) => {
                        setActiveRoomId(id);
                        state.select(id);
                        setReplaceId(null);
                        if (kind === "library") setDrawer(true);
                        else if (kind === "catalog") setDialog("catalog");
                        else {
                          setImportMode("furniture");
                          void run("Importando…", choose);
                        }
                      }}
                      move={(id, room) =>
                        void run("Moviendo a estancia…", () =>
                          moveToRoom(id, room),
                        )
                      }
                    />
                  ) : (
                    <p className="empty">
                      Añade una estancia, un mueble o un archivo GLB.
                    </p>
                  )}
                </div>
                <div className="panel-foot">
                  <button onClick={() => setDrawer(!drawer)}>
                    {drawer ? "Ocultar" : "Mostrar"} biblioteca
                  </button>
                </div>
              </aside>
              {hierarchyOpen && (
                <PanelResize
                  value={leftWidth}
                  onChange={setLeftWidth}
                  side="left"
                />
              )}
              <main className="viewport">
                {(pending || drawWall) && (
                  <div className="placement-bar" role="status">
                    {pending ? (
                      <>
                        <strong>{pending.item.name}</strong>
                        <select
                          aria-label="Superficie de colocación"
                          value={pending.support}
                          onChange={(e) =>
                            setPending((p) =>
                              p
                                ? { ...p, support: e.target.value as Support }
                                : p,
                            )
                          }
                        >
                          <option value="floor">Suelo</option>
                          <option value="surface">
                            Encima de una superficie
                          </option>
                          <option value="wall">Pared</option>
                          <option value="ceiling">Techo</option>
                        </select>
                        <button
                          onClick={() =>
                            setPending((p) =>
                              p ? { ...p, angle: (p.angle + 90) % 360 } : p,
                            )
                          }
                        >
                          Girar 90° · R
                        </button>
                        <span>Clic para colocar</span>
                      </>
                    ) : (
                      <>
                        <strong>Dibujar pared</strong>
                        <span>Marca inicio y final · Mayús alinea</span>
                        <NumberField
                          label="Altura de pared"
                          value={room.height}
                          unit="m"
                          onChange={(height) => {
                            if (height < 0.1 || height > 8)
                              throw Error("Altura entre 0,1 y 8 m");
                            setRoom((r) => ({ ...r, height }));
                          }}
                        />
                      </>
                    )}
                    <button
                      onClick={() => {
                        setPending(null);
                        setDrawWall(false);
                      }}
                    >
                      Cancelar · Esc
                    </button>
                  </div>
                )}
                <Viewport
                  onVariant={(id, value) =>
                    state.commit((d) => {
                      d.selections[id] = value;
                    })
                  }
                  anchor={
                    anchoring &&
                    !dialog &&
                    !pending &&
                    !drawWall &&
                    !measuring &&
                    viewMode !== "walk"
                      ? {
                          align: anchorNormal,
                          onDone: () => setAnchoring(false),
                        }
                      : undefined
                  }
                  measureMode={
                    measuring && (doc.measurements?.length ?? 0) < 100
                  }
                  onMeasure={(a, b) =>
                    state.commit((d) => {
                      d.measurements ??= [];
                      if (d.measurements.length >= 100) return;
                      d.measurements.push({
                        id: crypto.randomUUID(),
                        name: `Medida ${d.measurements.length + 1}`,
                        unit: measurementUnit,
                        a,
                        b,
                        visible: true,
                      });
                    })
                  }
                  navigationSettings={navigationSettings}
                  onNavigationSettings={changeNavigation}
                  inputDisabled={
                    !!dialog || !!contextMenu || !!busy || videoActive
                  }
                  roomId={activeRoom?.id}
                  viewMode={viewMode}
                  onViewMode={setViewMode}
                  cutaway={doc.lighting?.cutaway ?? true}
                  onCutaway={(cutaway) =>
                    state.commit((d) => {
                      d.lighting = {
                        ...(d.lighting ?? defaultLighting),
                        cutaway,
                      };
                    })
                  }
                  placement={
                    pending
                      ? {
                          object: pending.built.group,
                          support: pending.support,
                          angle: pending.angle,
                          onValidate: insertionValidator,
                          floorHeight: activeRoom
                            ? (built?.map
                                .get(activeRoom.id)
                                ?.getWorldPosition(new Vector3()).y ?? 0)
                            : 0,
                          ceilingHeight:
                            (activeRoom?.roomConfig?.height ?? 2.7) +
                            (activeRoom
                              ? (built?.map
                                  .get(activeRoom.id)
                                  ?.getWorldPosition(new Vector3()).y ?? 0)
                              : 0),
                          onPlace: (matrix) => {
                            if (!busy)
                              void run("Colocando modelo…", () =>
                                commitPlacement(matrix),
                              );
                          },
                          onCancel: () => setPending(null),
                        }
                      : null
                  }
                  wallDrawing={
                    drawWall
                      ? {
                          height: room.height,
                          thickness: room.thickness,
                          onComplete: finishWall,
                        }
                      : null
                  }
                  document={displayed}
                  onOpenXRBrowser={
                    native
                      ? () =>
                          void run("Preparando vista en navegador…", () =>
                            exportWeb(true),
                          )
                      : undefined
                  }
                  cache={cache}
                  selection={state.selection}
                  onSelect={selectNode}
                  onContext={context}
                  onTransforms={
                    compare ||
                    (selectedRoots.some((n) => n.roomConfig) &&
                      state.tool === "scale")
                      ? undefined
                      : transforms
                  }
                  onTransformError={setError}
                  onValidateTransforms={checkPlacement}
                  onInteractionChange={setInteracting}
                  proportions={proportions}
                  mode={state.tool}
                  onReady={onReady}
                  camera={camera}
                  onCamera={onCamera}
                  onSaveView={(name, camera, mode) =>
                    state.commit((d) => {
                      d.views ??= [];
                      d.views.push({
                        id: crypto.randomUUID(),
                        name,
                        camera,
                        mode,
                        published: false,
                        roomId: activeRoom?.id,
                      });
                    })
                  }
                  onRemoveView={(id) =>
                    state.commit((d) => {
                      d.views = d.views?.filter((v) => v.id !== id);
                    })
                  }
                  onRenameView={(id, name) =>
                    state.commit((d) => {
                      const v = d.views?.find((v) => v.id === id);
                      if (v) v.name = name;
                    })
                  }
                  onPublishView={(id, value) =>
                    state.commit((d) => {
                      const v = d.views?.find((v) => v.id === id);
                      if (v) v.published = value;
                    })
                  }
                  onNavigationReady={navigationReady}
                  guides={showGrid && !compare}
                  isolated={isolated}
                  snap={snap}
                />
                {!doc.nodes.length && (
                  <div className="viewport-empty">
                    <h2>Escena vacía</h2>
                    <button
                      onClick={() => {
                        setRoomEditId(null);
                        setRoom(defaultRoom);
                        setDialog("room");
                      }}
                    >
                      Crear estancia
                    </button>
                    <button onClick={() => setDialog("templates")}>
                      Elegir plantilla
                    </button>
                    <button
                      className="primary"
                      onClick={() => void run("Importando…", choose)}
                    >
                      Importar modelo
                    </button>
                    <button onClick={() => void run("Cargando demo…", demo)}>
                      Abrir salón de ejemplo
                    </button>
                  </div>
                )}
              </main>
              {inspectorOpen && (
                <PanelResize
                  value={rightWidth}
                  onChange={setRightWidth}
                  side="right"
                />
              )}
              <aside
                key={state.selection.join(":")}
                inert={!!compare}
                className={`inspector contextual-inspector ${!inspectorOpen ? "inspector-hidden" : ""}`}
                style={{ width: rightWidth }}
              >
                <div className="panel-heading">
                  <h2>
                    {viewMode === "walk"
                      ? "Recorrido"
                      : multiple
                        ? "Selección"
                        : sceneContext
                          ? "Estancia"
                          : selected?.surfaceRole ||
                              hiddenArchitecture.has(selected?.id ?? "")
                            ? "Superficie"
                            : "Mueble"}
                  </h2>
                  <span>
                    {multiple
                      ? `${state.selection.length} piezas`
                      : selected
                        ? ""
                        : "Escena"}
                  </span>
                  <button
                    aria-label="Ocultar inspector"
                    title="Ocultar inspector"
                    onClick={() => setInspectorOpen(false)}
                  >
                    ×
                  </button>
                </div>
                {viewMode === "walk" ? (
                  <section className="walk-inspector">
                    <h3>Recorrer la estancia</h3>
                    <p>Arrastra para mirar y usa el teclado para caminar.</p>
                    <dl>
                      <dt>W A S D / flechas</dt>
                      <dd>Avanzar y desplazarse</dd>
                      <dt>Mayús</dt>
                      <dd>Caminar más rápido</dd>
                      <dt>V / Esc</dt>
                      <dd>Volver a editar</dd>
                    </dl>
                    <p className="field-help">
                      Ajusta la altura de los ojos en los controles de la vista.
                    </p>
                    <TourPanel
                      built={built}
                      views={doc.views}
                      draft={tourDraft}
                      onDraft={setTourDraft}
                      getCamera={() => cameraRef.current ?? doc.camera}
                      commit={state.commit}
                    />
                    <button
                      className="primary"
                      onClick={() => setViewMode("scene")}
                    >
                      Volver a editar
                    </button>
                  </section>
                ) : !multiple && sceneContext ? (
                  sceneInspector()
                ) : multiple ? (
                  <section className="multiple-inspector">
                    <h3>{state.selection.length} piezas seleccionadas</h3>
                    <p>
                      Se mueven, giran y cambian de tamaño juntas alrededor de
                      su centro. Ctrl o Mayús + clic añade o quita piezas.
                    </p>
                    <div className="row">
                      <button onClick={duplicate}>Duplicar selección</button>
                      <button onClick={removeSelection}>
                        Quitar selección
                      </button>
                    </div>
                    <ArrangementPanel
                      doc={doc}
                      built={built}
                      ids={state.selection}
                      primary={selected!.id}
                      cache={cache}
                      limits={placementLimits}
                      transforms={transforms}
                      commit={state.commit}
                      onSelect={state.selectMany}
                    />
                    {selectedRoots.length >= 2 &&
                      selectedRoots.every((n) => n.roomConfig) && (
                        <button
                          onClick={() => {
                            try {
                              let id = "";
                              state.commit((d) => {
                                id = mergeRooms(
                                  d,
                                  selectedRoots.map((n) => n.id),
                                );
                              });
                              setActiveRoomId(id);
                              state.select(id);
                            } catch (e) {
                              setError(
                                e instanceof Error ? e.message : String(e),
                              );
                            }
                          }}
                        >
                          Combinar estancias
                        </button>
                      )}
                    <button
                      onClick={() => {
                        setLibName("Conjunto de piezas");
                        setDialog("library");
                      }}
                    >
                      Guardar conjunto
                    </button>
                    {selectionLocked && (
                      <p className="warning">
                        Hay una pieza o un grupo padre bloqueado. Desbloquéalo
                        para transformar el conjunto.
                      </p>
                    )}
                    <fieldset disabled={selectionLocked || !!compare}>
                      <h3>Centro del conjunto</h3>
                      <div className="triple">
                        {["X", "Y", "Z"].map((axis, i) => (
                          <NumberField
                            key={axis}
                            label={`Centro ${axis}`}
                            unit="m"
                            value={selectionPivot.getComponent(i)}
                            onChange={(v) => {
                              const delta = new Vector3();
                              delta.setComponent(
                                i,
                                v - selectionPivot.getComponent(i),
                              );
                              transformTogether(
                                new Matrix4().makeTranslation(
                                  delta.x,
                                  delta.y,
                                  delta.z,
                                ),
                              );
                            }}
                          />
                        ))}
                      </div>
                      <NumberField
                        label="Girar conjunto"
                        unit="°"
                        value={0}
                        onChange={(v) =>
                          transformTogether(
                            new Matrix4()
                              .makeTranslation(...selectionPivot.toArray())
                              .multiply(
                                new Matrix4().makeRotationY(
                                  (v * Math.PI) / 180,
                                ),
                              )
                              .multiply(
                                new Matrix4().makeTranslation(
                                  ...selectionPivot.clone().negate().toArray(),
                                ),
                              ),
                          )
                        }
                      />
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={proportions}
                          onChange={(e) => setProportions(e.target.checked)}
                        />
                        Mantener proporciones
                      </label>
                      <button
                        onClick={() => {
                          const bounds = new Box3();
                          selectedObjects.forEach((o) =>
                            bounds.expandByObject(o),
                          );
                          if (!bounds.isEmpty())
                            transformTogether(
                              new Matrix4().makeTranslation(
                                0,
                                -bounds.min.y,
                                0,
                              ),
                            );
                        }}
                      >
                        Apoyar conjunto en suelo
                      </button>
                    </fieldset>
                  </section>
                ) : selected ? (
                  <>
                    <button
                      className="inspector-back"
                      onClick={() =>
                        activeRoom && selectTreeNode(activeRoom.id)
                      }
                    >
                      ‹ {activeRoom?.name ?? "Escena"}
                    </button>
                    <section className="inspector-object-summary">
                      <h3>{selected.name}</h3>
                      <div
                        className="dimension-summary"
                        aria-label="Dimensiones de la selección"
                      >
                        {["Ancho", "Alto", "Fondo"].map((label, axis) => (
                          <span key={label}>
                            <small>{label}</small>
                            <strong>
                              {(
                                dims.getComponent(axis) *
                                Math.abs(physicalScale.getComponent(axis))
                              ).toFixed(2)}{" "}
                              m
                            </strong>
                          </span>
                        ))}
                      </div>
                      <div
                        className="inspector-tools"
                        aria-label="Herramientas de la selección"
                      >
                        {(["translate", "rotate", "scale"] as const).map(
                          (mode, i) => (
                            <button
                              key={mode}
                              aria-pressed={state.tool === mode}
                              onClick={() => useEditor.setState({ tool: mode })}
                            >
                              {["Mover", "Girar", "Tamaño"][i]}
                            </button>
                          ),
                        )}
                      </div>
                      <p className="field-help">
                        {state.tool === "translate"
                          ? "Arrastra la pieza sobre su apoyo. La flecha vertical cambia su altura."
                          : state.tool === "rotate"
                            ? "Gira con el aro horizontal. Mayús permite ajustar con precisión."
                            : "Selecciona una herramienta o introduce una medida exacta."}
                      </p>
                      <label>
                        Nombre
                        <input
                          value={selected.name}
                          onChange={(e) =>
                            updateNode(selected.id, (n) => {
                              n.name = e.target.value || "Objeto";
                            })
                          }
                        />
                      </label>
                      <div className="row">
                        <button onClick={duplicate}>Duplicar</button>
                        <button onClick={removeSelection}>Quitar</button>
                        <button
                          onClick={() => {
                            setLibName(selected.name);
                            setDialog("library");
                          }}
                        >
                          Guardar recurso
                        </button>
                      </div>
                      <details className="inspector-disclosure">
                        <summary>Visibilidad y bloqueo</summary>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={selected.visible}
                            onChange={(e) =>
                              updateNode(selected.id, (n) => {
                                n.visible = e.target.checked;
                              })
                            }
                          />
                          Visible en escena
                        </label>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={selected.published}
                            onChange={(e) =>
                              updateNode(selected.id, (n) => {
                                n.published = e.target.checked;
                              })
                            }
                          />
                          Incluir en publicación
                        </label>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={selected.locked}
                            onChange={(e) =>
                              updateNode(selected.id, (n) => {
                                n.locked = e.target.checked;
                              })
                            }
                          />
                          Bloquear transformación
                        </label>
                      </details>
                    </section>
                    {selected.stairs && (
                      <StairPanel node={selected} commit={state.commit} />
                    )}
                    <PhysicsPanel node={selected} commit={state.commit} />
                    <AudioPanel
                      doc={doc}
                      node={selected}
                      cache={cache}
                      commit={state.commit}
                    />
                    <SourcePanel
                      key={selected.id}
                      doc={doc}
                      node={selected}
                      cache={cache}
                      commit={state.commit}
                    />
                    {!selected.roomConfig && !selected.surfaceRole && (
                      <>
                        <ArrangementPanel
                          doc={doc}
                          built={built}
                          ids={state.selection}
                          primary={selected!.id}
                          cache={cache}
                          limits={placementLimits}
                          transforms={transforms}
                          commit={state.commit}
                          onSelect={state.selectMany}
                        />
                        <ModelMetadataPanel
                          key={selected.id}
                          node={selected}
                          commit={state.commit}
                        />
                        <BehaviorPanel
                          node={selected}
                          doc={doc}
                          commit={state.commit}
                        />
                        <ReflectionPanel
                          node={selected}
                          commit={state.commit}
                        />
                      </>
                    )}
                    {(!hiddenArchitecture.has(selected.id) ||
                      selected.surfaceRole === "wall" ||
                      selected.surfaceRole === "stairs") && (
                      <section>
                        <h3>
                          {selected.surfaceRole ? "Geometría" : "Colocación"}
                        </h3>
                        {selected.roomConfig && (
                          <button
                            className="room-edit-button"
                            onClick={() => {
                              const r = selected.roomConfig
                                ? selected
                                : doc.nodes.find(
                                    (n) => n.id === selected.parentId,
                                  )!;
                              setRoomEditId(r.id);
                              setRoom(r.roomConfig!);
                              setDialog("room");
                            }}
                          >
                            Editar medidas de estancia
                          </button>
                        )}
                        {shear ? (
                          <p>
                            Este nodo contiene cizallamiento. Se conserva su
                            matriz; la edición TRS está bloqueada.
                          </p>
                        ) : (
                          <fieldset disabled={selectionLocked || !!compare}>
                            <div className="triple">
                              {["X", "Y", "Z"].map((axis, i) => (
                                <NumberField
                                  key={axis}
                                  label={`Posición ${axis}`}
                                  value={pos.getComponent(i)}
                                  unit="m"
                                  onChange={(v) =>
                                    editTransform("position", i, v)
                                  }
                                />
                              ))}
                            </div>
                            <NumberField
                              label="Giro Y"
                              value={(euler.y * 180) / Math.PI}
                              unit="°"
                              onChange={(v) => editTransform("rotation", 1, v)}
                            />
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={navigationSettings.advancedAxes}
                                onChange={(e) =>
                                  changeNavigation({
                                    advancedAxes: e.target.checked,
                                  })
                                }
                              />
                              Mostrar ejes avanzados
                            </label>
                            <label>
                              Superficie de movimiento
                              <select
                                aria-label="Apoyo de la pieza"
                                value={selected.support ?? "floor"}
                                onChange={(e) =>
                                  updateNode(selected.id, (n) => {
                                    n.support = e.target.value as Support;
                                  })
                                }
                              >
                                <option value="floor">
                                  Suelo · movimiento horizontal
                                </option>
                                <option value="surface">
                                  Superficie · mantener altura
                                </option>
                                <option value="wall">
                                  Pared · movimiento vertical
                                </option>
                                <option value="ceiling">
                                  Techo · mantener altura
                                </option>
                              </select>
                            </label>
                            <h3>Medidas del modelo</h3>
                            <div className="triple">
                              {["Ancho", "Alto", "Fondo"].map((label, i) => (
                                <NumberField
                                  key={label}
                                  label={label}
                                  disabled={!!selected.roomConfig}
                                  value={
                                    dims.getComponent(i) *
                                    Math.abs(physicalScale.getComponent(i))
                                  }
                                  unit="m"
                                  onChange={(v) => {
                                    if (dims.getComponent(i) > 0)
                                      editTransform(
                                        "scale",
                                        i,
                                        v /
                                          dims.getComponent(i) /
                                          (physicalScale.getComponent(i) /
                                            Math.abs(scale.getComponent(i))),
                                      );
                                  }}
                                />
                              ))}
                            </div>
                            <p className="field-help">
                              Ancho, alto y fondo en metros. Puedes escribir cm
                              o mm. Ajusta una medida conocida para calibrar la
                              escala.
                            </p>
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={selected.measured ?? false}
                                onChange={(e) =>
                                  updateNode(selected.id, (n) => {
                                    n.measured = e.target.checked;
                                  })
                                }
                              />
                              He contrastado las medidas reales
                            </label>
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={proportions}
                                onChange={(e) =>
                                  setProportions(e.target.checked)
                                }
                              />
                              Mantener proporciones
                            </label>
                            {!proportions && (
                              <p className="warning">
                                La escala no uniforme deforma geometría y
                                texturas. No crea una talla comercial nueva.
                              </p>
                            )}
                            <button
                              onClick={() => {
                                if (!object) return;
                                const bounds = new Box3().setFromObject(object);
                                const world =
                                  new Vector3().setFromMatrixPosition(
                                    object.matrixWorld,
                                  );
                                world.y +=
                                  (activeRoom
                                    ? (built?.map
                                        .get(activeRoom.id)
                                        ?.getWorldPosition(new Vector3()).y ??
                                      0)
                                    : 0) - bounds.min.y;
                                object.parent?.worldToLocal(world);
                                transform(
                                  selected.id,
                                  new Matrix4()
                                    .compose(world, rot, scale)
                                    .toArray(),
                                );
                              }}
                            >
                              Apoyar en suelo
                            </button>
                          </fieldset>
                        )}
                      </section>
                    )}
                    <section>
                      <h3>Apariencia</h3>
                      {isMesh ? (
                        <>
                          <label>
                            Superficie
                            <select
                              value={slot}
                              onChange={(e) => setSlot(Number(e.target.value))}
                            >
                              {materials.map((m, i) => (
                                <option key={i} value={i}>
                                  {m.name || `Material ${i + 1}`} · {i + 1}
                                </option>
                              ))}
                            </select>
                          </label>
                          {material && (
                            <>
                              <label>
                                Textura y relieve
                                <select
                                  aria-label="Textura y relieve"
                                  value={
                                    selected.materials[String(slot)]?.surface ??
                                    "original"
                                  }
                                  onChange={(e) =>
                                    updateNode(selected.id, (n) => {
                                      const surface = e.target.value as Surface;
                                      n.materials[String(slot)] = {
                                        ...n.materials[String(slot)],
                                        surface,
                                        ...(surface === "original"
                                          ? {}
                                          : {
                                              color: surfacePresets.find(
                                                (p) => p.id === surface,
                                              )?.color,
                                              tileSize: surfacePresets.find(
                                                (p) => p.id === surface,
                                              )?.tileSize,
                                              roughness:
                                                surfacePresets.find(
                                                  (p) => p.id === surface,
                                                )?.roughness ?? 0.8,
                                              metalness: 0,
                                            }),
                                      };
                                    })
                                  }
                                >
                                  <option value="original">
                                    Original del modelo
                                  </option>
                                  {surfacePresets.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <details className="material-gallery">
                                <summary>Ver revestimientos</summary>
                                <div className="surface-grid">
                                  {surfacePresets.map((p) => (
                                    <button
                                      key={p.id}
                                      title={p.use}
                                      aria-label={`Aplicar ${p.name}`}
                                      onClick={() =>
                                        updateNode(selected.id, (n) => {
                                          n.materials[String(slot)] = {
                                            surface: p.id,
                                            color: p.color,
                                            roughness: p.roughness,
                                            tileSize: p.tileSize,
                                            metalness: 0,
                                          };
                                        })
                                      }
                                    >
                                      <img
                                        src={`./materials/${p.id}.png`}
                                        alt=""
                                      />
                                      <span>{p.name}</span>
                                    </button>
                                  ))}
                                </div>
                              </details>
                              {selected.materials[String(slot)]?.surface &&
                                selected.materials[String(slot)].surface !==
                                  "original" && (
                                  <div className="double">
                                    <NumberField
                                      label={
                                        selected.surfaceRole
                                          ? "Tamaño de patrón"
                                          : "Escala de textura"
                                      }
                                      unit={selected.surfaceRole ? "m" : ""}
                                      value={
                                        selected.materials[String(slot)]
                                          ?.tileSize ?? 1
                                      }
                                      onChange={(v) => {
                                        if (v < 0.05 || v > 10)
                                          throw Error("Tamaño entre 0,05 y 10");
                                        updateNode(selected.id, (n) => {
                                          n.materials[String(slot)] = {
                                            ...n.materials[String(slot)],
                                            tileSize: v,
                                          };
                                        });
                                      }}
                                    />
                                    <NumberField
                                      label="Giro de textura"
                                      unit="°"
                                      value={
                                        selected.materials[String(slot)]
                                          ?.rotation ?? 0
                                      }
                                      onChange={(v) =>
                                        updateNode(selected.id, (n) => {
                                          n.materials[String(slot)] = {
                                            ...n.materials[String(slot)],
                                            rotation: ((v % 360) + 360) % 360,
                                          };
                                        })
                                      }
                                    />
                                  </div>
                                )}
                              <ColorField
                                label="Color del material"
                                value={`#${material.color.getHexString()}`}
                                onChange={(color) =>
                                  updateNode(selected.id, (n) => {
                                    n.materials[String(slot)] = {
                                      ...n.materials[String(slot)],
                                      color,
                                    };
                                  })
                                }
                              />
                              <label>
                                Rugosidad
                                <input
                                  aria-label="Rugosidad"
                                  type="range"
                                  min="0"
                                  max="1"
                                  step=".05"
                                  value={material.roughness}
                                  onChange={(e) =>
                                    updateNode(selected.id, (n) => {
                                      n.materials[String(slot)] = {
                                        ...n.materials[String(slot)],
                                        roughness: Number(e.target.value),
                                      };
                                    })
                                  }
                                />
                              </label>
                              <label>
                                Metal
                                <input
                                  aria-label="Metal"
                                  type="range"
                                  min="0"
                                  max="1"
                                  step=".05"
                                  value={material.metalness}
                                  onChange={(e) =>
                                    updateNode(selected.id, (n) => {
                                      n.materials[String(slot)] = {
                                        ...n.materials[String(slot)],
                                        metalness: Number(e.target.value),
                                      };
                                    })
                                  }
                                />
                              </label>
                              <PhysicalMaterialPanel
                                material={material}
                                change={(patch) =>
                                  updateNode(selected.id, (n) => {
                                    n.materials[String(slot)] = {
                                      ...n.materials[String(slot)],
                                      ...patch,
                                    };
                                  })
                                }
                              />
                            </>
                          )}
                        </>
                      ) : (
                        <p>
                          Selecciona una superficie en el árbol o directamente
                          en el visor para editar su material.
                        </p>
                      )}
                      <button
                        onClick={() => {
                          setOptionType(isMesh ? "color" : "visibility");
                          setOptionName(selected.name);
                          setDialog("option");
                        }}
                      >
                        + Crear variante
                      </button>
                    </section>
                    <section>
                      <h3>Opciones de este objeto</h3>
                      {doc.options
                        .filter((o) => o.nodeId === selected.id)
                        .map((o) => (
                          <div className="option-row" key={o.id}>
                            <label>
                              {o.label}
                              <select
                                value={doc.selections[o.id] ?? o.initial}
                                onChange={(e) =>
                                  state.commit((d) => {
                                    d.selections[o.id] = e.target.value;
                                  })
                                }
                              >
                                {o.values.map((v) => (
                                  <option value={v.id} key={v.id}>
                                    {v.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button
                              title="Quitar opción"
                              onClick={() =>
                                state.commit((d) => {
                                  d.options = d.options.filter(
                                    (x) => x.id !== o.id,
                                  );
                                  delete d.selections[o.id];
                                })
                              }
                            >
                              ×
                            </button>
                          </div>
                        ))}
                    </section>
                  </>
                ) : (
                  <section className="inspector-empty">
                    <span className="outline-object">◇</span>
                    <h3>Selecciona una pieza</h3>
                    <p>
                      Pulsa sobre un objeto o búscalo en la jerarquía para
                      editarlo.
                    </p>
                    <p>
                      Las opciones que definas aquí estarán disponibles en la
                      presentación y en la publicación web.
                    </p>
                  </section>
                )}
              </aside>
            </div>
            {drawer && !focus && (
              <section className="library-drawer">
                <div className="section-heading">
                  <div className="row">
                    <button
                      aria-pressed={resourceTab === "library"}
                      onClick={() => setResourceTab("library")}
                    >
                      Biblioteca
                    </button>
                    <button
                      aria-pressed={resourceTab === "scene"}
                      onClick={() => setResourceTab("scene")}
                    >
                      Recursos de esta escena
                    </button>
                    <span>Recursos disponibles en este proyecto</span>
                  </div>
                  <input
                    placeholder="Buscar recursos…"
                    aria-label="Buscar recursos"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div
                  className="asset-strip"
                  ref={stripRef}
                  tabIndex={0}
                  aria-label="Recursos desplazables"
                >
                  {resourceTab === "scene" &&
                    doc.nodes
                      .filter(
                        (n) =>
                          doc.nodes.some((c) => c.parentId === n.id) &&
                          n.name.toLowerCase().includes(search.toLowerCase()),
                      )
                      .map((n) => (
                        <article key={n.id} className="scene-resource">
                          <button
                            onClick={() => {
                              state.select(n.id);
                              setLibName(n.name);
                            }}
                          >
                            {n.name}
                          </button>
                          <small>
                            {descendants(doc.nodes, n.id).size - 1} elementos de
                            jerarquía
                          </small>
                          <button
                            onClick={() => {
                              state.select(n.id);
                              setLibName(n.name);
                              setDialog("library");
                            }}
                          >
                            Confirmar como modelo ↗
                          </button>
                        </article>
                      ))}
                  {resourceTab === "library" && (
                    <>
                      {library
                        .filter(
                          (a) =>
                            libraryVisible(a.scope, doc.id) &&
                            `${a.name} ${a.category} ${a.tags.join(" ")}`
                              .toLowerCase()
                              .includes(search.toLowerCase()),
                        )
                        .map((a) => (
                          <article key={a.id} className="asset-card">
                            <button
                              onClick={() =>
                                void run("Preparando recurso…", () => insert(a))
                              }
                              title="Insertar una instancia"
                            >
                              <img src={a.thumbnail} alt={a.name} />
                              <span>{a.name}</span>
                              <small>
                                {a.category} ·{" "}
                                {a.scope.kind === "all-projects"
                                  ? "Todos los proyectos"
                                  : a.scope.kind === "single-project"
                                    ? "Este proyecto"
                                    : "Varios proyectos"}
                              </small>
                            </button>
                            <button
                              className="favorite"
                              aria-label={`Favorito ${a.name}`}
                              aria-pressed={a.favorite}
                              onClick={() =>
                                void run(
                                  "Actualizando biblioteca…",
                                  async () => {
                                    await saveLibrary({
                                      ...a,
                                      favorite: !a.favorite,
                                    });
                                    await refresh();
                                  },
                                )
                              }
                            >
                              {a.favorite ? "★" : "☆"}
                            </button>
                          </article>
                        ))}
                      {!library.filter((a) => libraryVisible(a.scope, doc.id))
                        .length && (
                        <div className="library-empty">
                          <h3>Tu biblioteca empieza en esta escena.</h3>
                          <p>
                            Selecciona un grupo y pulsa «Guardar recurso». Sus
                            originales se comparten sin duplicarlos.
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>
            )}
            <footer className="statusbar">
              <span>
                {busy || notice || "Preparado"}
                {busy && <span className="spinner" />}
              </span>
              <span>
                {native
                  ? "Proyecto local · SQLite"
                  : "Modo de desarrollo · datos del navegador"}
              </span>
            </footer>
          </div>
        )
      )}
      {error && (
        <div role="alert" className="toast error">
          <span>{error}</span>
          <button onClick={() => setError("")} aria-label="Cerrar error">
            ×
          </button>
        </div>
      )}
      {busy && !videoActive && (
        <div className="operation-progress" role="status">
          <span className="spinner" />
          <div>
            <strong>{busy}</strong>
            {templateProgress.total > 0 ? (
              <>
                <progress
                  value={templateProgress.done}
                  max={templateProgress.total}
                />
                <small>
                  {templateProgress.done} / {templateProgress.total} modelos
                </small>
              </>
            ) : (
              <progress aria-label={busy} />
            )}
          </div>
        </div>
      )}
      {contextMenu && selected && (
        <div
          className="context-dismiss"
          onPointerDown={() => setContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu(null);
          }}
        >
          <div
            className="context-menu"
            role="menu"
            aria-label={`Acciones de ${selected.name}`}
            style={{
              left: Math.max(
                8,
                Math.min(contextMenu.x, window.innerWidth - 235),
              ),
              top: Math.max(
                8,
                Math.min(contextMenu.y, window.innerHeight - 490),
              ),
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              const buttons = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:not(:disabled)",
                ),
              );
              const index = buttons.indexOf(
                document.activeElement as HTMLButtonElement,
              );
              if (e.key === "Escape") {
                e.preventDefault();
                setContextMenu(null);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                buttons[
                  (index + (e.key === "ArrowDown" ? 1 : buttons.length - 1)) %
                    buttons.length
                ]?.focus();
              }
            }}
          >
            <strong>
              {multiple ? `${state.selection.length} piezas` : selected.name}
            </strong>
            {!multiple && (
              <button
                role="menuitem"
                onClick={() => {
                  setRenaming({ id: selected.id, value: selected.name });
                  setContextMenu(null);
                }}
              >
                Renombrar <kbd>{shortcutLabel(shortcuts.rename)}</kbd>
              </button>
            )}
            <button
              role="menuitem"
              onClick={() => {
                if (selectionObject) setCamera(fitCamera(selectionObject));
                setContextMenu(null);
              }}
            >
              Centrar pieza <kbd>{shortcutLabel(shortcuts.frame)}</kbd>
            </button>
            {!multiple &&
              !selected.roomConfig &&
              !hiddenArchitecture.has(selected.id) && (
                <button
                  role="menuitem"
                  disabled={!!compare || selectionLocked}
                  onClick={() => {
                    setReplaceId(selected.id);
                    setContextMenu(null);
                    setDialog("catalog-manager");
                  }}
                >
                  Sustituir desde catálogo…
                </button>
              )}
            <button
              role="menuitem"
              onClick={() => {
                setIsolated(isolated ? null : state.selection);
                setContextMenu(null);
              }}
            >
              {isolated ? "Volver a escena" : "Aislar pieza"}
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setDialog("comparison");
                setContextMenu(null);
              }}
            >
              Comparar con otra pieza…
            </button>
            <button
              role="menuitem"
              onClick={() => {
                state.commit((d) => {
                  d.film ??= { shots: [] };
                  if (d.film.shots.length < 60)
                    d.film.shots.push(
                      makeShot(selected.id, "orbit-left", selected.name),
                    );
                });
                setContextMenu(null);
                setDialog("film");
              }}
            >
              Crear plano de vídeo
            </button>
            {!multiple && selected.parentId && (
              <button
                role="menuitem"
                onClick={() => {
                  state.select(selected.parentId);
                  setContextMenu(null);
                }}
              >
                Seleccionar grupo padre
              </button>
            )}
            <button
              role="menuitem"
              disabled={!!compare}
              onClick={() => {
                duplicate();
                setContextMenu(null);
              }}
            >
              Duplicar
            </button>
            <button
              role="menuitem"
              disabled={!!compare}
              onClick={() => {
                state.commit((d) => {
                  for (const n of d.nodes)
                    if (selectedRoots.some((r) => r.id === n.id))
                      n.visible = !selected.visible;
                });
                setContextMenu(null);
              }}
            >
              {selected.visible ? "Ocultar pieza" : "Mostrar pieza"}
            </button>
            <button
              role="menuitem"
              disabled={!!compare}
              onClick={() => {
                setLibName(multiple ? "Conjunto de piezas" : selected.name);
                setDialog("library");
                setContextMenu(null);
              }}
            >
              Guardar en biblioteca…
            </button>
            <button
              role="menuitem"
              disabled={!!compare}
              className="danger-action"
              onClick={() => {
                removeSelection();
                setContextMenu(null);
              }}
            >
              Quitar de la escena
            </button>
          </div>
        </div>
      )}
      {notice && page === "home" && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      <DialogBox
        title={replaceId ? "Sustituir pieza" : "Mis catálogos"}
        description={
          replaceId
            ? "Elige la nueva pieza. Se conservan posición y giro; las opciones ligadas a la geometría sustituida se retiran. Puedes deshacer."
            : "Organiza colecciones personales y selecciones de cada proyecto."
        }
        open={dialog === "catalog-manager"}
        onClose={() => setDialog(null)}
      >
        <button onClick={() => setDialog("resource-packs")}>
          Paquetes de recursos…
        </button>
        <CatalogManager
          items={catalogItems}
          library={library.filter((a) =>
            page === "editor" && doc
              ? libraryVisible(a.scope, doc.id)
              : a.scope.kind === "all-projects",
          )}
          global={globalCatalogs}
          local={page === "editor" ? (doc?.catalogs ?? []) : undefined}
          onGlobal={saveGlobalCatalogs}
          onLocal={
            page === "editor"
              ? (catalogs) =>
                  state.commit((d) => {
                    d.catalogs = catalogs;
                  })
              : undefined
          }
          onInsert={page === "editor" ? useCatalogKey : undefined}
        />
      </DialogBox>
      <DialogBox
        title="Paquetes de recursos"
        description="Importa y comparte bibliotecas con modelos y metadatos."
        open={dialog === "resource-packs"}
        onClose={() => setDialog(null)}
      >
        <ResourcePacks library={library} onRefresh={refresh} />
      </DialogBox>
      <DialogBox
        title="Exportaciones"
        description="Archivos generados, con vista previa e historial por proyecto."
        open={dialog === "outputs"}
        onClose={() => setDialog(null)}
      >
        <OutputGallery
          projectId={page === "editor" ? doc?.id : undefined}
          onWeb={(id) => {
            void run("Abriendo publicación…", async () => {
              setPreview(await invoke("preview_web", { id }));
              setExternalPreview(false);
              setDialog(null);
            });
          }}
        />
      </DialogBox>
      <DialogBox
        title={
          projectAction?.kind === "delete"
            ? "Eliminar proyecto"
            : "Renombrar proyecto"
        }
        description={
          projectAction?.kind === "delete"
            ? "Se retira de tus proyectos. Sus modelos compartidos y exportaciones se conservan."
            : "El nombre identifica el proyecto; sus modelos y ajustes se conservan."
        }
        open={!!projectAction}
        onClose={() => setProjectAction(null)}
        footer={
          <button
            className="primary"
            disabled={
              !!busy ||
              (projectAction?.kind === "rename" && !projectName.trim())
            }
            onClick={() =>
              void run("Actualizando proyecto…", async () => {
                if (!projectAction) return;
                if (projectAction.kind === "delete")
                  await deleteProject(projectAction.project.id);
                else {
                  const d = await readProject(projectAction.project.id);
                  d.name = projectName.trim();
                  d.modified = new Date().toISOString();
                  await saveProject(
                    d,
                    projectAction.project.thumbnail || undefined,
                  );
                }
                await refresh();
                setProjectAction(null);
              })
            }
          >
            {projectAction?.kind === "delete"
              ? "Eliminar proyecto"
              : "Guardar nombre"}
          </button>
        }
      >
        {projectAction?.kind === "rename" ? (
          <label>
            Nombre del proyecto
            <input
              autoFocus
              aria-label="Nuevo nombre del proyecto"
              maxLength={180}
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
            />
          </label>
        ) : (
          <p>
            <strong>{projectAction?.project.name}</strong>
          </p>
        )}
      </DialogBox>
      <DialogBox
        title="Configuración"
        description="Preferencias de esta aplicación y catálogos reutilizables."
        open={dialog === "settings"}
        onClose={() => setDialog(null)}
      >
        <section className="appearance-settings">
          <h3>Apariencia</h3>
          {themeControl}
        </section>
        <details>
          <summary>Licencia</summary>
          <LicensePanel />
        </details>
        <NavigationPreferences
          value={navigationSettings}
          onChange={changeNavigation}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={sounds}
            onChange={(e) => {
              setSounds(e.target.checked);
              localStorage.setItem("atelier-sounds", String(e.target.checked));
            }}
          />
          Sonidos de edición, pasos y exportación
        </label>
        <AudioPreferences disabled={!sounds} />
        <CreatorCredit />
        <LegalNotices />
        {page === "editor" && (
          <section className="layout-settings">
            <h3>Área de trabajo</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={showGrid}
                onChange={(e) => setShowGrid(e.target.checked)}
              />
              Mostrar cuadrícula del suelo
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={snap}
                onChange={(e) => setSnap(e.target.checked)}
              />
              Ajustar movimientos a la distancia elegida
            </label>
            <p className="muted">
              Límites y colisiones activos: las piezas deben caber en la
              estancia.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={focus}
                onChange={(e) => setFocus(e.target.checked)}
              />
              Concentración · ocultar paneles
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={inspectorOpen}
                onChange={(e) => setInspectorOpen(e.target.checked)}
              />
              Mostrar inspector
            </label>
            <button
              onClick={() => {
                setLeftWidth(190);
                setRightWidth(240);
                setDrawer(false);
                setInspectorOpen(true);
                setFocus(false);
              }}
            >
              Restablecer distribución
            </button>
          </section>
        )}
        <div className="row">
          <button onClick={() => setDialog("catalog-manager")}>
            Gestionar catálogos
          </button>
          <button onClick={() => setDialog("outputs")}>
            Ver todas las exportaciones
          </button>
          <button onClick={() => setDialog("recovery")}>
            Recuperar proyectos…
          </button>
          <button onClick={() => setDialog("shortcuts")}>
            Atajos y navegación
          </button>
        </div>
      </DialogBox>
      <DialogBox
        title="Buscar acciones"
        description="Acciones disponibles en el contexto actual."
        open={dialog === "palette"}
        onClose={() => setDialog(null)}
      >
        <ActionPalette
          actions={actionList}
          onClose={() => setDialog(null)}
          onError={setError}
        />
      </DialogBox>
      <DialogBox
        title="Medir y seccionar"
        description="Cotas y cortes del proyecto, conservados al guardar."
        open={dialog === "precision"}
        onClose={() => setDialog(null)}
      >
        {doc && (
          <PrecisionPanel
            unit={measurementUnit}
            setUnit={setMeasurementUnit}
            built={built}
            selected={selected?.id ?? null}
            doc={doc}
            commit={state.commit}
            measuring={measuring}
            setMeasuring={(v) => {
              setMeasuring(v);
              useEditor.setState({ tool: "select" });
              if (v) {
                setDialog(null);
                setNotice(
                  "Marca dos puntos sobre la geometría. Esc termina la medición.",
                );
              }
            }}
          />
        )}
      </DialogBox>
      <DialogBox
        title="Enlace publicado y QR"
        description="Código QR generado localmente para una dirección HTTPS."
        open={dialog === "published-link"}
        onClose={() => setDialog(null)}
      >
        {doc && <PublishedLinkPanel doc={doc} />}
      </DialogBox>
      <DialogBox
        title="Presupuesto"
        description="Cantidades y precios del proyecto, con captura de la vista actual."
        open={dialog === "budget"}
        onClose={() => setDialog(null)}
      >
        {doc && (
          <BudgetPanel
            doc={doc}
            commit={state.commit}
            capture={() =>
              renderImage(
                { ...doc, camera: cameraRef.current ?? doc.camera },
                1400,
                900,
              )
            }
          />
        )}
      </DialogBox>
      <DialogBox
        title="Crear espacios desde un plano"
        description="Calibra una imagen con una medida conocida y marca las zonas interiores."
        open={dialog === "plan-import"}
        onClose={() => setDialog(null)}
      >
        <PlanImportPanel
          onCreate={(nodes, resources) => {
            if (!doc) return;
            const roots = nodes.filter((n) => !n.parentId);
            if (built && doc.nodes.length) {
              const existing = new Box3().setFromObject(built.group);
              const left = Math.min(
                ...roots.map(
                  (n) => n.matrix[12] - (n.roomConfig?.width ?? 0) / 2,
                ),
              );
              if (!existing.isEmpty())
                for (const n of roots)
                  n.matrix[12] += existing.max.x + 1 - left;
            }
            state.commit((d) => {
              d.nodes.push(...nodes);
              Object.assign(d.resources, resources);
            });
            state.select(roots[0]?.id ?? null);
            setDialog(null);
            setNotice(
              "Espacios creados junto al contenido existente. Puedes moverlos y conectarlos desde el inspector.",
            );
          }}
        />
      </DialogBox>
      <DialogBox
        title="Recuperación de proyectos"
        description="Abre una copia de recuperación sin sustituir el proyecto original."
        open={dialog === "recovery"}
        onClose={() => setDialog(null)}
      >
        <RecoveryPanel
          onOpen={(d) => {
            openDoc(d);
            setDialog(null);
            void refresh();
          }}
        />
      </DialogBox>
      <DialogBox
        title="Atajos y navegación"
        description="Las acciones más útiles, a un clic o con el teclado. Los atajos de herramientas se pausan mientras escribes."
        open={dialog === "shortcuts"}
        onClose={() => setDialog(null)}
      >
        <button
          onClick={() => {
            setDialog(null);
            setTutorialRequest((n) => n + 1);
          }}
        >
          Primeros pasos · tutorial guiado
        </button>
        <ShortcutHelp />
      </DialogBox>
      <DialogBox
        title="Importar modelo"
        description="Revisa la estructura real del archivo antes de incorporarlo."
        open={dialog === "import"}
        footer={
          <button
            className="primary"
            disabled={!!busy || !staged}
            onClick={() => void run("Incorporando escena…", confirmImport)}
          >
            Confirmar importación
          </button>
        }
        onClose={() => {
          setDialog(null);
          setStaged(null);
        }}
      >
        {staged && (
          <>
            <div className="import-facts">
              <strong>{staged.name}</strong>
              <span>
                {(staged.bytes / 1048576).toFixed(2)} MB · {staged.nodes.length}{" "}
                nodos
              </span>
            </div>
            <p>
              Se conservan jerarquía, matrices y materiales compatibles. Los
              nombres no se usan como identificadores.
            </p>
            {staged.nodes.length <= 2 && (
              <p className="warning">
                El archivo puede contener una malla fusionada. No se han
                reconocido muebles independientes.
              </p>
            )}
            <div className="double">
              <label>
                Unidades del archivo
                <select
                  value={importUnits}
                  onChange={(e) =>
                    setImportUnits(e.target.value as typeof importUnits)
                  }
                >
                  <option value="m">Metros · glTF estándar</option>
                  <option value="cm">Centímetros</option>
                  <option value="mm">Milímetros</option>
                  <option value="in">Pulgadas</option>
                  <option value="ft">Pies</option>
                </select>
              </label>
              <label>
                Eje vertical
                <select
                  value={importUp}
                  onChange={(e) =>
                    setImportUp(e.target.value as typeof importUp)
                  }
                >
                  <option value="Y">Y · glTF estándar</option>
                  <option value="Z">Z</option>
                </select>
              </label>
            </div>
            <p className="field-help">
              Atelier trabaja en metros. Corrige estos valores solo si el
              archivo se exportó sin convertir sus unidades o ejes.
            </p>
            {staged.warnings.map((w) => (
              <p className="warning" key={w}>
                {w}
              </p>
            ))}
            <label>
              Destino
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value)}
              >
                <option value="scene">Importar como escena</option>
                {activeRoom && (
                  <option value="furniture">
                    Añadir modelo a {activeRoom.name}
                  </option>
                )}
                <option value="library">
                  Añadir a biblioteca como escena reutilizable
                </option>
                <option value="both">Escena y biblioteca</option>
              </select>
            </label>
            <p>
              Después podrás confirmar los grupos que quieras guardar como
              modelos.
            </p>
          </>
        )}
      </DialogBox>
      <DialogBox
        title="Guardar recurso"
        description="Confirma que este grupo representa una pieza reutilizable. La revisión conserva sus matrices y referencias."
        open={dialog === "library"}
        onClose={() => setDialog(null)}
        footer={
          <button
            className="primary"
            disabled={!!busy}
            onClick={() => void run("Guardando recurso…", register)}
          >
            Guardar revisión
          </button>
        }
      >
        <label>
          Nombre
          <input value={libName} onChange={(e) => setLibName(e.target.value)} />
        </label>
        <label>
          Categoría
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </label>
        <label>
          Disponible en
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all-projects">Todos los proyectos</option>
            <option value="selected-projects">Proyectos elegidos</option>
            <option value="single-project">Solo este proyecto</option>
          </select>
        </label>
        {scope === "selected-projects" &&
          [
            ...recents,
            ...(doc && !recents.some((r) => r.id === doc.id)
              ? [{ id: doc.id, name: doc.name }]
              : []),
          ].map((p) => (
            <label className="check" key={p.id}>
              <input
                type="checkbox"
                checked={scopeProjects.includes(p.id)}
                onChange={(e) =>
                  setScopeProjects((v) =>
                    e.target.checked
                      ? [...v, p.id]
                      : v.filter((id) => id !== p.id),
                  )
                }
              />
              {p.name}
            </label>
          ))}
      </DialogBox>
      <DialogBox
        title="Opción para el cliente"
        description="Estas opciones declarativas se guardan con el proyecto y se publican con el visor."
        open={dialog === "option"}
        onClose={() => setDialog(null)}
        footer={
          <button
            className="primary"
            onClick={optionCreate}
            disabled={!optionName.trim()}
          >
            Crear opción
          </button>
        }
      >
        <label>
          Etiqueta
          <input
            value={optionName}
            onChange={(e) => setOptionName(e.target.value)}
          />
        </label>
        <label>
          Tipo
          <select
            value={optionType}
            aria-label="Tipo de opción"
            onChange={(e) => setOptionType(e.target.value as typeof optionType)}
          >
            {isMesh && (
              <>
                <option value="color">Color</option>
                <option value="material">
                  Acabado: color, rugosidad y metal
                </option>
              </>
            )}
            <option value="visibility">Visibilidad</option>
            <option value="model">Modelo alternativo</option>
          </select>
        </label>
        {optionType === "model" && (
          <>
            <label>
              Modelo alternativo de esta escena
              <select
                aria-label="Modelo alternativo de esta escena"
                value={alternativeId}
                onChange={(e) => setAlternativeId(e.target.value)}
              >
                <option value="">Elige un grupo o modelo</option>
                {doc?.nodes
                  .filter((n) => n.id !== selected?.id)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} · {n.id.slice(0, 4)}
                    </option>
                  ))}
              </select>
            </label>
            <p>
              Se alinea el centro de apoyo inferior de ambos modelos. Cada uno
              conserva su tamaño y orientación; revisa el encuadre antes de
              publicar.
            </p>
          </>
        )}
        {optionType !== "visibility" &&
          optionType !== "model" &&
          optionColors.map((c, i) => (
            <div className="row" key={i}>
              <input
                aria-label={`Color ${i + 1}`}
                type="color"
                value={c}
                onChange={(e) =>
                  setOptionColors((v) =>
                    v.map((x, j) => (j === i ? e.target.value : x)),
                  )
                }
              />
              <input
                aria-label={`Nombre del acabado ${i + 1}`}
                value={optionLabels[i]}
                onChange={(e) =>
                  setOptionLabels((v) =>
                    v.map((x, j) => (j === i ? e.target.value : x)),
                  )
                }
              />
            </div>
          ))}
      </DialogBox>
      <DialogBox
        title={roomEditId ? "Medidas de estancia" : "Nueva estancia"}
        description="Dimensiones interiores, paredes y techo. Los muebles conservan sus medidas al redimensionar la estancia."
        open={dialog === "room"}
        onClose={() => setDialog(null)}
        footer={
          <button
            className="primary"
            onClick={() => void run("Creando habitación…", addRoom)}
          >
            {roomEditId ? "Aplicar medidas" : "Crear estancia"}
          </button>
        }
      >
        <RoomControls value={room} onChange={setRoom} />
      </DialogBox>
      <DialogBox
        title="Catálogo de muebles"
        description="Modelos incluidos con autor, licencia y dimensiones. Selecciona uno y colócalo en la escena."
        open={dialog === "catalog"}
        onClose={() => setDialog(null)}
      >
        <button onClick={() => setDialog("catalog-manager")}>
          Catálogos personales, de proyecto y recursos…
        </button>
        <CatalogPanel
          items={catalogItems}
          busy={!!busy}
          onInsert={(item) =>
            void run("Preparando modelo…", () => useCatalogItem(item))
          }
        />
      </DialogBox>
      <DialogBox
        title="Plantillas de estancias"
        description="Cada plantilla abre un nuevo proyecto editable con arquitectura y mobiliario."
        open={dialog === "templates"}
        onClose={() => setDialog(null)}
      >
        <div className="template-grid dialog-templates">
          {roomTemplates.map((t) => (
            <button
              key={t.id}
              className="template-card"
              disabled={!!busy}
              onClick={() =>
                void run(`Preparando ${t.name.toLowerCase()}…`, () =>
                  createTemplate(t),
                )
              }
            >
              <img src={`./templates/${t.id}.png`} alt={t.name} />
              <strong>{t.name}</strong>
              <small>
                {t.size[0]} × {t.size[1]} m
              </small>
            </button>
          ))}
        </div>
      </DialogBox>
      <DialogBox
        title="Secuencia de vídeo"
        description="Ordena estancias y planos. Las cámaras, tiempos y transiciones se guardan con el proyecto."
        open={dialog === "film"}
        onClose={() => setDialog(null)}
      >
        {doc && (
          <FilmPanel
            commit={state.commit}
            document={doc}
            cache={cache}
            camera={cameraRef.current ?? doc.camera}
            aspect={
              Number(resolution.split("x")[0]) /
              Number(resolution.split("x")[1])
            }
            onChange={(shots) =>
              state.commit((d) => {
                d.film = { ...d.film, shots };
              })
            }
            onExport={() => {
              setVideoSource("sequence");
              setDialog("export");
              if (native)
                void invoke<{ version: string }>("encoder_probe")
                  .then((r) => setEncoder(r.version))
                  .catch((e) => setEncoder(String(e)));
            }}
          />
        )}
      </DialogBox>
      <DialogBox
        title="Comparar modelos"
        description="Elige dos piezas o estancias y examínalas sin modificar su colocación."
        open={dialog === "comparison"}
        onClose={() => setDialog(null)}
      >
        {doc && (
          <ComparisonPanel
            document={doc}
            cache={cache}
            selection={state.selection}
            built={built}
            targets={doc.nodes.filter(
              (n) =>
                !hiddenArchitecture.has(n.id) &&
                (n.catalogId ||
                  rooms.some((r) => r.id === n.id || r.id === n.parentId)),
            )}
          />
        )}
      </DialogBox>
      <DialogBox
        title="Exportaciones pendientes"
        description="Continuar trabajos guardados"
        open={dialog === "video-jobs"}
        onClose={() => setDialog(null)}
      >
        <VideoJobsPanel
          onResume={(id) => {
            setDialog("export");
            void run("Recuperando exportación…", () => exportVideo(true, id));
          }}
        />
      </DialogBox>
      <DialogBox
        title="Escenarios"
        description="Compara y recupera estados completos de la escena"
        open={dialog === "scenarios"}
        onClose={() => setDialog(null)}
      >
        {dialog === "scenarios" && doc && (
          <ScenariosPanel
            document={doc}
            cache={cache}
            camera={cameraRef.current ?? doc.camera}
            onChange={state.commit}
          />
        )}
      </DialogBox>
      <DialogBox
        title="Foto HD"
        description="Captura progresiva en este equipo"
        open={dialog === "photo"}
        onClose={() => setDialog(null)}
      >
        {dialog === "photo" && doc && (
          <PhotoPanel
            document={{
              ...(displayed ?? doc),
              camera: cameraRef.current ?? doc.camera,
            }}
            cache={cache}
          />
        )}
      </DialogBox>
      <DialogBox
        title="Exportar proyecto"
        description="Cada salida genera archivos reales en la carpeta local de exportaciones."
        open={dialog === "export"}
        onClose={() => {
          if (!videoActive) setDialog(null);
        }}
      >
        <button disabled={videoActive} onClick={() => setDialog("outputs")}>
          Historial de exportaciones…
        </button>
        <button
          disabled={videoActive || !native}
          onClick={() => setDialog("video-jobs")}
        >
          Exportaciones pendientes…
        </button>
        <div className="export-grid">
          <button disabled={!!busy} onClick={() => setDialog("photo")}>
            <strong>Foto HD</strong>
            <small>Luz indirecta y reflejos · captura progresiva local</small>
          </button>
          <button disabled={!!busy} onClick={() => setDialog("published-link")}>
            <strong>Enlace publicado y QR</strong>
            <small>Abrir una publicación desde otro dispositivo</small>
          </button>
          <button disabled={!!busy} onClick={() => setDialog("budget")}>
            <strong>Presupuesto PDF</strong>
            <small>Piezas, superficies, precios y vista actual</small>
          </button>
          <button
            disabled={!!busy}
            onClick={() => void run("Ensamblando publicación…", exportWeb)}
          >
            <strong>Configurador web ↗</strong>
            <small>Visor interactivo para alojar en una web</small>
          </button>
          <button
            disabled={!!busy || !selected}
            onClick={() => void run("Exportando selección…", exportSelection)}
          >
            <strong>Selección GLB</strong>
            <small>Solo la pieza y sus dependencias</small>
          </button>
          <button
            disabled={!!busy || !native}
            onClick={() =>
              void run("Empaquetando proyecto…", async () => {
                const path = await invoke<string | null>("portable_save", {
                  document: doc,
                });
                if (path) setNotice(`Proyecto portable guardado: ${path}`);
              })
            }
          >
            <strong>Proyecto portable</strong>
            <small>Documento editable y recursos</small>
          </button>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={publishScenarios}
            disabled={!!busy || !doc?.snapshots.length}
            onChange={(e) => setPublishScenarios(e.target.checked)}
          />
          Incluir los escenarios guardados en la publicación web
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={publishAR}
            disabled={!!busy}
            onChange={(e) => setPublishAR(e.target.checked)}
          />
          Preparar piezas de suelo para AR · GLB y USDZ, hasta 20 piezas
        </label>
        <div className="row">
          <label>
            Resolución
            <select
              value={resolution}
              aria-label="Resolución"
              disabled={videoActive}
              onChange={(e) => setResolution(e.target.value)}
            >
              <option value="1280x720">1280 × 720 · 16:9</option>
              <option value="1920x1080">1920 × 1080 · 16:9</option>
              <option value="720x1280">720 × 1280 · 9:16</option>
              <option value="1080x1080">1080 × 1080 · 1:1</option>
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={transparent}
              onChange={(e) => setTransparent(e.target.checked)}
            />
            PNG transparente
          </label>
          <button
            disabled={!!busy}
            onClick={() => void run("Renderizando PNG…", exportImage)}
          >
            Exportar PNG
          </button>
        </div>
        <hr />
        <h3>Vídeo</h3>
        <div className="row">
          <label>
            Contenido
            <select
              aria-label="Contenido del vídeo"
              value={videoSource}
              disabled={videoActive}
              onChange={(e) =>
                setVideoSource(e.target.value as "orbit" | "sequence")
              }
            >
              <option value="orbit">Órbita rápida</option>
              <option value="sequence">Secuencia de planos</option>
            </select>
          </label>
          <button disabled={videoActive} onClick={() => setDialog("film")}>
            Editar secuencia…
          </button>
        </div>
        <p>
          {videoSource === "sequence"
            ? "Se renderizarán los planos activos, en su orden, con las cámaras y transiciones de la previsualización."
            : "Usa un arco de 90° para mantener visible el interior, o 360° para productos."}{" "}
          Mantén esta ventana abierta hasta terminar.
        </p>
        <div className="row">
          <label>
            Duración (s)
            <input
              type="number"
              min="1"
              max="180"
              value={videoSeconds}
              disabled={videoActive || videoSource === "sequence"}
              onChange={(e) => setDuration(Number(e.target.value))}
            />
          </label>
          <label>
            FPS
            <select
              value={fps}
              aria-label="FPS"
              disabled={videoActive}
              onChange={(e) => setFps(Number(e.target.value))}
            >
              {[24, 25, 30, 60].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <span>{Math.max(1, Math.round(videoSeconds * fps))} fotogramas</span>
          <label>
            Arco
            <select
              aria-label="Arco de cámara"
              value={orbitDegrees}
              disabled={videoActive || videoSource === "sequence"}
              onChange={(e) => setOrbitDegrees(Number(e.target.value))}
            >
              <option value="90">90° · Interior</option>
              <option value="180">180°</option>
              <option value="360">360° · Producto</option>
            </select>
          </label>
        </div>
        <label>
          Calidad MP4
          <select
            aria-label="Calidad MP4"
            value={videoQuality}
            disabled={videoActive}
            onChange={(e) => setVideoQuality(e.target.value)}
          >
            <option value="draft">Borrador · codificación rápida</option>
            <option value="balanced">Equilibrada</option>
            <option value="high">
              Alta · archivo mayor y codificación lenta
            </option>
          </select>
        </label>
        {doc && (
          <fieldset disabled={videoActive}>
            <label className="check">
              <input
                type="checkbox"
                checked={doc.film?.soundtrack ?? false}
                onChange={(e) =>
                  state.commit((d) => {
                    d.film = {
                      shots: [],
                      ...d.film,
                      soundtrack: e.target.checked,
                    };
                  })
                }
              />
              Audio en MP4 · pistas y sonido espacial
            </label>
            {doc.film?.soundtrack && (
              <label>
                Volumen · {Math.round((doc.film.volume ?? 0.3) * 100)}%
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={doc.film.volume ?? 0.3}
                  onChange={(e) =>
                    state.commit((d) => {
                      d.film = {
                        shots: [],
                        ...d.film,
                        volume: Number(e.target.value),
                      };
                    })
                  }
                />
              </label>
            )}
            <small>
              Mezcla la pista del montaje y los emisores de la escena según la
              posición de la cámara. Si no hay pistas, se usa el ambiente
              integrado.
            </small>
          </fieldset>
        )}
        <small className="encoder-state">
          {encoder || "Comprobando encoder…"}
        </small>
        <div className="row">
          <button
            disabled={
              !!busy ||
              !Number.isFinite(videoSeconds) ||
              videoSeconds <= 0 ||
              videoSeconds > 180
            }
            onClick={() =>
              void run("Renderizando fotogramas…", () => exportVideo(false))
            }
          >
            Secuencia PNG
          </button>
          <button
            className="primary"
            disabled={
              !!busy ||
              !Number.isFinite(videoSeconds) ||
              videoSeconds <= 0 ||
              videoSeconds > 180
            }
            onClick={() =>
              void run("Renderizando vídeo…", () => exportVideo(true))
            }
          >
            Exportar MP4
          </button>
          {native && (
            <button
              disabled={!!busy}
              onClick={() =>
                void run("Comprobando FFmpeg…", async () => {
                  const r = await invoke<{ version: string }>("encoder_choose");
                  setEncoder(r.version);
                })
              }
            >
              Elegir FFmpeg
            </button>
          )}
          {native && (
            <button
              disabled={!!busy}
              onClick={() =>
                void run("Comprobando codificador de Windows…", async () => {
                  const r = await invoke<{ version: string }>("encoder_native");
                  setEncoder(r.version);
                })
              }
            >
              Usar codificador integrado
            </button>
          )}
        </div>
        <VideoProgress />
        {output && (
          <div className="output-result">
            <strong>Archivo generado</strong>
            <p>{output.path}</p>
            {native && (
              <button onClick={() => void invoke("reveal_exports")}>
                Abrir carpeta de exportaciones
              </button>
            )}
          </div>
        )}
      </DialogBox>
      {presentation && presentationCache && (
        <div className="presentation-overlay">
          <header>
            <span>Presentación · {presentation.title}</span>
            <button
              onClick={() => {
                setPresentation(null);
                void presentationCache.dispose();
                setPresentationCache(null);
              }}
            >
              Volver al editor
            </button>
          </header>
          <Configurator
            scene={presentation.scene}
            cache={presentationCache}
            title={presentation.title}
            onOpenXRBrowser={
              native
                ? () =>
                    void run("Preparando vista en navegador…", () =>
                      exportWeb(true),
                    )
                : undefined
            }
          />
        </div>
      )}
      {preview && (
        <div className="presentation-overlay">
          <header>
            <div>
              <strong>Vista previa de la publicación exportada</strong>
              <small>{output?.path} · servidor local, sin editor</small>
              {externalPreview && (
                <small>
                  Mantén Atelier abierto mientras recorres la vista en el
                  navegador.
                </small>
              )}
            </div>
            <div className="row">
              <button
                onClick={() =>
                  void run("Abriendo navegador…", async () => {
                    await invoke("preview_open_browser");
                    setExternalPreview(true);
                  })
                }
              >
                Abrir en navegador
              </button>
              <button onClick={() => void invoke("reveal_exports")}>
                Abrir carpeta
              </button>
              <button
                onClick={() => {
                  setPreview("");
                  void invoke("preview_stop");
                }}
              >
                Volver al editor
              </button>
            </div>
          </header>
          <iframe
            src={preview}
            title="Publicación exportada independiente"
            allow="xr-spatial-tracking; fullscreen"
            allowFullScreen
          />
        </div>
      )}
    </>
  );
}
