import { createElement, act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { PerspectiveCamera, Scene } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  defaultRoom,
  identity,
  newProject,
  type CameraState,
  type Project,
  type SceneNode,
} from "../packages/document";
import { AssetCache, type buildScene } from "../packages/scene-core";
import { ScenarioCompare } from "../packages/viewer-runtime/ScenarioCompare";
import {
  Viewport,
  type ViewMode,
  type ViewportProps,
} from "../packages/viewer-runtime/Viewport";

/**
 * Mounts the real Viewport with the real React DOM. Only the GPU side and the
 * leaf controls are replaced: SpatialAudio is a direct child of Contents, so its
 * render count is the render count of Contents.
 */
const probe = vi.hoisted(() => {
  class FakeNode {
    childNodes: FakeNode[] = [];
    parentNode: FakeNode | null = null;
    style: Record<string, unknown> = { setProperty() {} };
    dataset: Record<string, string> = {};
    options: FakeNode[] = [];
    namespaceURI = "http://www.w3.org/1999/xhtml";
    textContent = "";
    constructor(
      readonly nodeName: string,
      readonly nodeType = 1,
    ) {}
    get tagName() {
      return this.nodeName;
    }
    get ownerDocument() {
      return document;
    }
    get firstChild(): FakeNode | null {
      return this.childNodes[0] ?? null;
    }
    get lastChild(): FakeNode | null {
      return this.childNodes.at(-1) ?? null;
    }
    appendChild(child: FakeNode) {
      return this.insertBefore(child, null);
    }
    insertBefore(child: FakeNode, before: FakeNode | null) {
      child.parentNode?.removeChild(child);
      const at = before ? this.childNodes.indexOf(before) : Infinity;
      this.childNodes.splice(at, 0, child);
      child.parentNode = this;
      return child;
    }
    removeChild(child: FakeNode) {
      this.childNodes.splice(this.childNodes.indexOf(child), 1);
      child.parentNode = null;
      return child;
    }
    querySelector() {
      return null;
    }
    setAttribute() {}
    removeAttribute() {}
    addEventListener() {}
    removeEventListener() {}
  }
  const document = Object.assign(new FakeNode("#document", 9), {
    createElement: (name: string) => new FakeNode(name.toUpperCase()),
    createElementNS: (_: string, name: string) => new FakeNode(name),
    createTextNode: () => new FakeNode("#text", 3),
    documentElement: new FakeNode("HTML"),
    activeElement: null,
    pointerLockElement: null,
  });
  const window = {
    document,
    event: undefined,
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false }),
    HTMLIFrameElement: class {},
  };
  Object.assign(globalThis, {
    window,
    document,
    HTMLElement: FakeNode,
    HTMLCanvasElement: class {},
    localStorage: { getItem: () => null, setItem() {} },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  return {
    FakeNode,
    contents: 0,
    frames: new Set<{ current: (state: unknown, dt: number) => void }>(),
    /** Every render of the camera controls, in order. */
    controls: [] as {
      view: string;
      disabled?: boolean;
      cameraState: CameraState;
      onCamera: (c: CameraState) => void;
    }[],
    plan: null as CameraState | null,
    three: {} as Record<string, unknown>,
  };
});
vi.mock("@react-three/fiber", async () => {
  const { useEffect, useRef } = await import("react");
  return {
    Canvas: ({ children }: { children: unknown }) => children,
    useThree: () => probe.three,
    useFrame: (callback: () => void) => {
      const latest = useRef(callback);
      latest.current = callback;
      useEffect(() => {
        probe.frames.add(latest);
        return () => void probe.frames.delete(latest);
      }, []);
    },
  };
});
vi.mock("@react-three/drei", () => ({
  Grid: () => null,
  Html: () => null,
}));
vi.mock("../packages/viewer-runtime/SpatialAudio", () => ({
  SpatialAudio: () => {
    probe.contents++;
    return null;
  },
}));
vi.mock("../packages/viewer-runtime/CameraControls", () => ({
  CameraControls: (props: (typeof probe.controls)[number]) => {
    probe.controls.push(props);
    return null;
  },
}));
vi.mock("../packages/viewer-runtime/PlanNavigator", () => ({
  PlanNavigator: ({ camera }: { camera: CameraState }) => {
    probe.plan = camera;
    return null;
  },
}));
vi.mock("../packages/viewer-runtime/lighting", () => ({
  studioLighting: () => () => {},
  applyBackdrop: () => () => {},
  contrastBackdrop: () => "",
  sceneExposure: () => 1,
}));
const none = vi.hoisted(() => () => null);
vi.mock("../packages/viewer-runtime/RenderProfiler", () => ({
  RenderProfiler: none,
}));
vi.mock("../packages/viewer-runtime/Immersive", () => ({ Immersive: none }));
vi.mock("../packages/viewer-runtime/WalkControls", () => ({
  WalkControls: none,
}));
vi.mock("../packages/viewer-runtime/SelectionControls", () => ({
  SelectionControls: none,
}));
vi.mock("../packages/viewer-runtime/AnchorControls", () => ({
  AnchorControls: none,
}));
vi.mock("../packages/viewer-runtime/Placement", () => ({
  Placement: none,
  WallDrawing: none,
}));

const EVENTS = 20;
const pose = (i: number): CameraState => ({
  position: [8 + i / 100, 6, 9],
  target: [0, 0.8, 0],
  fov: 38,
});
const node = (name: string, patch: Partial<SceneNode> = {}): SceneNode => ({
  id: crypto.randomUUID(),
  name,
  parentId: null,
  asset: "generated",
  path: "",
  matrix: identity(),
  visible: true,
  published: true,
  locked: false,
  materials: {},
  ...patch,
});
/** One 4 x 4 m room with its shell plus loose nodes up to `count`. */
function project(count = 3000): Project {
  const doc = newProject("Hot path");
  const room = node("Room", {
    roomConfig: { ...defaultRoom, width: 4, depth: 4 },
  });
  const shell = (["ceiling", "north", "south", "east", "west"] as const).map(
    (surfaceRole) => node(surfaceRole, { surfaceRole, parentId: room.id }),
  );
  doc.nodes = [room, ...shell];
  while (doc.nodes.length < count) doc.nodes.push(node("Item"));
  return doc;
}

let root: Root | undefined;
let cache: AssetCache | undefined;
async function mount(
  view: (cache: AssetCache) => React.ReactNode,
  loading?: Promise<never>,
) {
  const camera = new PerspectiveCamera(38, 1.6, 0.02, 1000);
  camera.position.set(8, 6, 9);
  probe.contents = 0;
  probe.controls.length = 0;
  probe.three = {
    camera,
    scene: new Scene(),
    invalidate() {},
    setEvents() {},
    gl: {
      domElement: new probe.FakeNode("CANVAS"),
      shadowMap: {},
      compileAsync: async () => {},
    },
  };
  cache = new AssetCache(async () => {
    throw Error("The scene has no external assets");
  });
  // Nodes without geometry: the build and the hierarchy are the real ones.
  const { Group } = await import("three");
  vi.spyOn(cache, "get").mockReturnValue(
    loading ?? Promise.resolve({ root: new Group(), animations: [] } as never),
  );
  root = createRoot(new probe.FakeNode("DIV") as never);
  await act(async () => root!.render(view(cache!)));
  if (!loading) expect(probe.contents).toBeGreaterThan(0);
  return camera;
}
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  await cache?.dispose();
  vi.restoreAllMocks();
});

/** Counts JSON payloads that can only come from walking every node. */
async function documentSerializations(run: () => Promise<void>) {
  const stringify = JSON.stringify;
  let count = 0;
  const spy = vi.spyOn(JSON, "stringify").mockImplementation(((
    ...args: Parameters<typeof JSON.stringify>
  ) => {
    const text = stringify(...args);
    if (text?.length > 10_000) count++;
    return text;
  }) as typeof JSON.stringify);
  await run();
  spy.mockRestore();
  return count;
}
const controls = (mirrored = false) =>
  probe.controls.filter((c) => !!c.disabled === mirrored).at(-1)!;
async function moveCamera(events = EVENTS) {
  for (let i = 1; i <= events; i++)
    await act(async () => controls().onCamera(pose(i)));
}
function frame() {
  for (const callback of [...probe.frames]) callback.current({}, 0.016);
}

describe("viewport camera hot path", () => {
  it("does not serialize 3000 nodes or render Contents on camera events", async () => {
    const doc = project();
    const moved: CameraState[] = [];
    await mount((cache) =>
      createElement(Viewport, {
        document: doc,
        cache,
        onCamera: (c) => moved.push(c),
      }),
    );
    const before = probe.contents;
    const serialized = await documentSerializations(() => moveCamera());
    expect({ serialized, renders: probe.contents - before }).toEqual({
      serialized: 0,
      renders: 0,
    });
    // The host and the plan map still follow the camera.
    expect(moved).toHaveLength(EVENTS);
    expect(probe.plan).toEqual(pose(EVENTS));
  });

  it("does not serialize a document with computed lighting on camera events", async () => {
    const doc = project();
    doc.bake = {
      version: 1,
      asset: "a".repeat(64),
      revision: "b".repeat(64),
      created: "",
      resolution: 128,
      samples: 1,
      bounces: 1,
      meshCount: 1,
      seconds: 1,
    };
    // The lightmap never arrives: the keys are computed all the same.
    await mount(
      (cache) => createElement(Viewport, { document: doc, cache }),
      new Promise<never>(() => {}),
    );
    expect(await documentSerializations(() => moveCamera())).toBe(0);
  });

  it("feeds a mirrored camera to both comparison views without rendering Contents", async () => {
    const doc = project();
    await mount((cache) =>
      createElement(ScenarioCompare, { document: doc, cache }),
    );
    const before = probe.contents;
    const serialized = await documentSerializations(() => moveCamera());
    expect({ serialized, renders: probe.contents - before }).toEqual({
      serialized: 0,
      renders: 0,
    });
    expect(controls(true).cameraState).toEqual(pose(EVENTS));
    // The view that produced the camera is never asked to move to it.
    expect(controls().cameraState).toEqual(doc.camera);
  });

  it("does not render Contents when the host passes a new camera", async () => {
    const doc = project(10);
    let setCamera!: (c: CameraState) => void;
    await mount((cache) =>
      createElement(function Host() {
        const [camera, set] = useState<CameraState>(doc.camera);
        setCamera = set;
        return createElement(Viewport, {
          document: doc,
          cache,
          camera,
        });
      }),
    );
    const before = probe.contents;
    await act(async () => setCamera(pose(3)));
    expect(probe.controls.at(-1)!.cameraState).toEqual(pose(3));
    expect(probe.contents - before).toBe(0);
  });

  it("delivers a requested camera in the same render as its view mode", async () => {
    const doc = project(10);
    let go!: (patch: Partial<ViewportProps>) => void;
    await mount((cache) =>
      createElement(function Host() {
        const [patch, set] = useState<Partial<ViewportProps>>({
          viewMode: "walk" as ViewMode,
        });
        go = set;
        return createElement(Viewport, { document: doc, cache, ...patch });
      }),
    );
    probe.controls.length = 0;
    await act(async () =>
      go({ viewMode: "scene", cameraJump: { id: "jump", camera: pose(5) } }),
    );
    const first = probe.controls.find((c) => c.view === "scene")!;
    expect(first.cameraState).toEqual(pose(5));
  });

  it("finds the cutaway walls once per document and keeps hiding them", async () => {
    let reads = 0;
    const doc = project();
    for (const n of doc.nodes) {
      const role = n.surfaceRole;
      Object.defineProperty(n, "surfaceRole", {
        enumerable: true,
        get: () => {
          reads++;
          return role;
        },
      });
    }
    let built!: Awaited<ReturnType<typeof buildScene>>;
    const view = (document: Project) => (cache: AssetCache) =>
      createElement(Viewport, {
        document,
        cache,
        onReady: (b) => void (built = b),
      });
    const camera = await mount(view(doc));
    const hidden = () =>
      doc.nodes
        .slice(1, 6)
        .filter((n) => !built.map.get(n.id)!.visible)
        .map((n) => n.name);
    frame();
    // From +X +Z, the ceiling and the two walls in between open up.
    expect(hidden()).toEqual(["ceiling", "south", "east"]);
    camera.position.set(-8, 6, -9);
    reads = 0;
    for (let i = 0; i < EVENTS; i++) frame();
    expect(hidden()).toEqual(["ceiling", "north", "west"]);
    camera.position.set(0, 1.6, 0);
    frame();
    expect(hidden()).toEqual(["ceiling"]);
    // Only the five shell nodes may be read again, never the whole document.
    expect(reads).toBeLessThan(doc.nodes.length);

    const edited = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.name === "ceiling" ? { ...n, surfaceRole: undefined } : n,
      ),
    };
    await act(async () => root!.render(view(edited)(cache!)));
    frame();
    expect(hidden()).toEqual([]);
  });
});

describe("scene keys", () => {
  const load = () => import("../packages/viewer-runtime/scene-keys");
  it("reuses keys and walls for the same nodes and refreshes them on edits", async () => {
    const { behaviorKey, cutawayWalls, mirrorKey } = await load();
    const { nodes } = project(20);
    expect(cutawayWalls(nodes)).toBe(cutawayWalls(nodes));
    expect(cutawayWalls(nodes)).toHaveLength(5);
    expect(
      await documentSerializations(async () => {
        const large = project().nodes;
        for (let i = 0; i < EVENTS; i++) {
          behaviorKey(large);
          mirrorKey(large);
        }
      }),
    ).toBe(2);
    const moved = nodes.map((n, i) =>
      i === 7 ? { ...n, matrix: n.matrix.map((v) => v * 2) } : n,
    );
    expect(mirrorKey(moved)).not.toBe(mirrorKey(nodes));
    expect(behaviorKey(moved)).toBe(behaviorKey(nodes));
  });
});
