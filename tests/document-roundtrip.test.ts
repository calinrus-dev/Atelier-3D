import { beforeEach, describe, expect, it, vi } from "vitest";
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import type { z } from "zod";
import {
  defaultRoom,
  identity,
  newProject,
  projectSchema,
  validateProject,
  type Project,
  type SceneNode,
} from "../packages/document";
import { bakeRevision } from "../packages/document/bake";
import { contentHash } from "../packages/document/client-choice";
import { defaultBudget } from "../packages/document/commercial";
import { applyMeasurementEdit } from "../packages/document/dimensions";
import { LIMITS } from "../packages/document/format";
import { captureScenario, encodeProject } from "../packages/document/scenarios";
import { APP_VERSION } from "../packages/document/version";
import { publication } from "../packages/export-core";
import { AssetCache, exportGLB, sha256 } from "../packages/scene-core";
import { applyWallOpening } from "../packages/scene-core/wall-openings";

/** Stands in for the native store: JSON goes in and the same JSON comes out. */
const disk = vi.hoisted(() => new Map<string, string>());
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: async (command: string, args?: { id: string; document: Project }) => {
    if (command === "read_project") return JSON.parse(disk.get(args!.id)!);
    const name = command === "save_project" ? args!.document.id : command;
    disk.set(name, JSON.stringify(args?.document));
  },
}));
import { invoke, readProject, saveProject } from "../apps/desktop/src/backend";
import { editDocument } from "../apps/desktop/src/document-edit";
import { useEditor } from "../apps/desktop/src/store";
import { useProjectCommands } from "../apps/desktop/src/workspace/useProjectCommands";

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const asset = "a".repeat(64);
const node = (id: string, extra: Partial<SceneNode> = {}): SceneNode => ({
  id,
  parentId: null,
  name: id,
  asset,
  path: "",
  matrix: identity(),
  visible: true,
  published: true,
  locked: false,
  materials: {},
  ...extra,
});

/** A valid project that holds every object the schema can describe. */
function complete(hash = asset): Project {
  const doc = newProject("Completo");
  const { camera } = doc;
  const audio = {
    asset: hash,
    enabled: true,
    loop: true,
    volume: 1,
    start: 0,
    offset: 0,
    distance: 3,
  };
  const quote = {
    scenarioId: "s",
    label: "Roble",
    currency: "EUR" as const,
    total: 1,
    unpriced: 0,
    sceneHash: hash,
    sourceHash: hash,
  };
  const shot = {
    id: "shot",
    name: "Plano",
    targetId: "room",
    preset: "path" as const,
    duration: 4,
    enabled: true,
    transition: "cut" as const,
    height: 2,
    angle: 0,
    distance: 1,
    camera,
    path: [camera, camera],
  };
  Object.assign(doc, {
    resources: {
      [hash]: {
        name: "piece.glb",
        bytes: 12,
        credits: [
          {
            name: "Pieza",
            author: "Autor",
            license: "CC0-1.0",
            url: "https://example.com/",
          },
        ],
      },
    },
    nodes: [
      node("room", {
        roomConfig: {
          ...defaultRoom,
          cells: [{ x: -2.5, z: -2, width: 5, depth: 4 }],
          openings: [
            {
              id: "door",
              wall: "wall-north",
              kind: "door",
              offset: 1,
              width: 0.9,
              height: 2.1,
              sill: 0,
              frame: true,
              glass: false,
              leaf: {
                enabled: true,
                angle: 60,
                hinge: "start",
                color: "#ffffff",
              },
            },
          ],
          wallRefs: [
            { id: "wall-north", side: "north", x: -2.5, z: -2, length: 5 },
          ],
          slabOpenings: [
            { id: "hole", x: 0, z: 0, width: 1, depth: 1, surface: "floor" },
          ],
        },
      }),
      node("piece", {
        parentId: "room",
        audio,
        sourceBinding: {
          definitionId: "asset:1",
          revision: hash,
          name: "Origen",
          rootPath: "",
          units: "m",
          up: "Y",
        },
        stairs: { width: 1, height: 2, depth: 3, steps: 9 },
        mirror: { enabled: false, axis: "auto", reverse: false },
        behavior: {
          kind: "hinge",
          enabled: true,
          active: false,
          axis: "y",
          pivot: [0, 0, 0],
          amount: 90,
          period: 6,
          loop: false,
        },
        commercial: { sku: "S-1" },
        sourceInfo: { format: "ifc", expressId: 1, type: "IFCWALL" },
        materials: {
          0: {
            color: "#aabbcc",
            maps: { color: hash },
            liquid: { enabled: false },
            supply: {
              sku: "F-1",
              manufacturer: "Taller",
              unit: "ud",
              quantity: 1,
              unitPrice: 2,
            },
          },
        },
        wallConfig: { length: 1, height: 1, thickness: 0.1 },
        referenceSettings: {
          widthPixels: 1,
          heightPixels: 1,
          metresPerPixel: 1,
          referenceMetres: 1,
          opacity: 1,
        },
      }),
      ...Array.from({ length: 6 }, (_, i) => node(`extra-${i}`)),
    ],
    options: [
      {
        id: "option",
        label: "Acabado",
        nodeId: "piece",
        slot: 0,
        kind: "color",
        initial: "a",
        published: true,
        values: [
          { id: "a", label: "A" },
          { id: "b", label: "B" },
        ],
      },
    ],
    selections: { option: "a" },
    levels: [{ id: "level-0", name: "Baja", elevation: 0 }],
    zones: [{ id: "zone", name: "Día", roomIds: ["room"] }],
    views: [
      { id: "view", name: "Vista", camera, mode: "scene", published: true },
    ],
    measurements: [
      {
        id: "m",
        name: "Cota",
        a: [0, 0, 0],
        b: [1, 0, 0],
        anchorA: { nodeId: "room", point: [0, 0, 0] },
        anchorB: { nodeId: "room", point: [1, 0, 0] },
        visible: true,
      },
    ],
    lights: [
      {
        id: "lamp",
        name: "Luz",
        roomId: "room",
        kind: "point",
        position: [0, 2, 0],
        target: [0, 0, 0],
        kelvin: 3000,
        lumens: 800,
        range: 5,
        angle: 40,
        enabled: true,
        shadow: false,
      },
    ],
    lighting: {
      background: "auto",
      exposure: 1,
      section: { enabled: false, axis: "y", position: 1, flip: false },
      environment: {
        preset: "day",
        sunIntensity: 1,
        sunAzimuth: 0,
        sunElevation: 40,
        sunKelvin: 5500,
        ambient: 0.4,
        reflections: 0.3,
      },
    },
    budget: defaultBudget,
    bake: {
      version: 1,
      asset: hash,
      revision: hash,
      created: "",
      resolution: 128,
      samples: 1,
      bounces: 1,
      meshCount: 1,
      seconds: 1,
    },
    film: {
      audio,
      shots: [
        {
          ...shot,
          events: [
            {
              id: "e1",
              at: 0,
              kind: "variant",
              optionId: "option",
              valueId: "a",
            },
            { id: "e2", at: 1, kind: "light", lightId: "lamp", enabled: true },
            {
              id: "e3",
              at: 2,
              kind: "behavior",
              nodeId: "piece",
              active: true,
            },
          ],
        },
      ],
    },
    catalogs: [{ id: "c", name: "Catálogo", items: [] }],
    room: { width: 5, depth: 4, height: 2.7, thickness: 0.15 },
    resourcePack: {
      version: 1,
      entries: [
        {
          name: "Pieza",
          nodeIds: ["piece"],
          category: "",
          tags: [],
          thumbnail: "",
          revision: "1",
        },
      ],
    },
    issuedProposals: [
      {
        version: 1,
        projectId: doc.id,
        studio: "Taller",
        quotes: [quote],
        revision: hash,
      },
    ],
    clientDecision: {
      ...quote,
      format: "atelier-client-choice",
      version: 1,
      projectId: doc.id,
      revision: hash,
    },
  } satisfies Partial<Project>);
  const changed = json(doc);
  changed.nodes[2].name = "Movida";
  doc.snapshots = [
    captureScenario(doc, "Actual"),
    captureScenario(changed, "Reforma"),
  ];
  return json(doc);
}

type Schema = z.core.$ZodType;
const def = (schema: Schema) => (schema as z.core.$ZodTypes)._zod.def;
/** Objects inside a schema, without the closed ones, which refuse new fields. */
function describesObject(schema: Schema): boolean {
  const d = def(schema);
  if (d.type === "object")
    return !d.catchall || def(d.catchall).type !== "never";
  if (d.type === "optional" || d.type === "nullable")
    return describesObject(d.innerType);
  if (d.type === "array") return describesObject(d.element);
  if (d.type === "record") return describesObject(d.valueType);
  return d.type === "union" && d.options.some(describesObject);
}
/** Call `found` with every open object of a value, following its schema, and
 * return the paths of the schema that the value never fills. */
function visit(
  root: Schema,
  document: unknown,
  found: (object: object, path: string) => void,
) {
  const filled = new Set<string>(),
    empty = new Set<string>();
  const walk = (schema: Schema, value: unknown, path: string) => {
    if (!describesObject(schema)) return;
    const d = def(schema);
    if (d.type === "optional" || d.type === "nullable")
      return walk(d.innerType, value, path);
    if (d.type === "array" || d.type === "record") {
      const inner = d.type === "array" ? d.element : d.valueType;
      const items = Object.values(value ?? {});
      if (!items.length) empty.add(`${path}.*`);
      const of = def(inner);
      if (of.type !== "union")
        return items.forEach((item) => walk(inner, item, `${path}.*`));
      return of.options.forEach((option, i) =>
        walk(
          option,
          items.find((v) => matches(option, v)),
          `${path}.*|${i}`,
        ),
      );
    }
    if (d.type !== "object") throw Error(`Unsupported ${d.type} at ${path}`);
    if (!value || typeof value !== "object") return void empty.add(path);
    filled.add(path);
    for (const [key, field] of Object.entries(d.shape))
      if (path || key !== "architecture")
        walk(field, Reflect.get(value, key), path ? `${path}.${key}` : key);
    found(value, path);
  };
  walk(root, document, "");
  return [...empty].filter((path) => !filled.has(path));
}
const matches = (schema: Schema, value: unknown) =>
  (schema as z.ZodType).safeParse(value).success;

const unknown = { wind: 3, rows: [null, { gusts: false, note: "" }] };
/** The same project with a field from the future in every open object. */
function fromTheFuture(doc: Project, hash = asset) {
  let count = 0;
  const missing = visit(projectSchema, doc, (object, path) => {
    count++;
    // The store demands that every texture of a material is a resource.
    Object.assign(object, { future: path.endsWith(".maps") ? hash : unknown });
  });
  return { doc, count, missing };
}
/** Every place that holds the field, with its value. */
function futures(value: unknown, path = ""): string[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value)
    .flatMap(([key, item]) =>
      key === "future"
        ? [`${path} ${JSON.stringify(item)}`]
        : path || key !== "architecture"
          ? futures(item, `${path}/${key}`)
          : [],
    )
    .sort();
}
const stored = (id: string) => JSON.parse(disk.get(id)!);
beforeEach(() => disk.clear());

describe("unknown fields survive open, edit, save, reopen and portable", () => {
  it("fills every open object that the schema describes", () => {
    const { count, missing } = fromTheFuture(complete());
    expect(missing).toEqual([]);
    expect(count).toBeGreaterThan(80);
  });
  it.each([2, 3])("version %i", async (version) => {
    const { doc } = fromTheFuture(complete());
    const before = futures(doc);
    disk.set(
      doc.id,
      JSON.stringify({
        ...doc,
        version,
        ...(version === 3 && { writerVersion: "9.8.7", requires: [] }),
      }),
    );
    const opened = await readProject(doc.id);
    expect(futures(opened)).toEqual(before);

    let edited = editDocument(opened, (d) => {
      d.nodes[2].name = "Renombrada";
      d.nodes[1].materials[0].color = "#112233";
    });
    edited = editDocument(edited, (d) => {
      d.levels!.push({ id: "level-3", name: "Alta", elevation: 3 });
      d.lighting!.exposure = 1.2;
    });
    expect(futures(edited)).toEqual(before);

    await saveProject(edited);
    const file = stored(doc.id);
    expect(file).toMatchObject({
      version: 3,
      writerVersion: APP_VERSION,
      requires: ["scenario-deltas"],
      snapshots: [{ label: "Actual" }, { base: doc.snapshots[0].id }],
    });
    expect(file.snapshots[1].placed).toHaveLength(1);
    const reopened = await readProject(doc.id);
    expect(futures(reopened)).toEqual(before);
    expect(reopened.snapshots).toEqual(opened.snapshots);

    await invoke("portable_save", { document: reopened });
    expect(stored("portable_save")).toEqual(file);
    const portable = validateProject(stored("portable_save"));
    expect(portable).toEqual(reopened);
    expect(futures(portable)).toEqual(before);
  });
  it("copies the value instead of sharing it with the input", () => {
    const { doc } = fromTheFuture(complete());
    const opened = validateProject(doc) as Project & { future: object };
    expect(opened.future).toEqual(unknown);
    expect(opened.future).not.toBe(unknown);
  });
  it("recomputes the derived architecture instead of keeping its fields", () => {
    const doc = validateProject(complete());
    Object.assign(doc.architecture!, { future: 1 });
    expect(validateProject(json(doc)).architecture).not.toHaveProperty(
      "future",
    );
  });
  it("still refuses a new field in the closed objects", () => {
    const doc = complete();
    doc.lighting!.solarStudy = {
      latitude: 40,
      longitude: -3,
      date: "2026-12-29",
      time: "12:00",
      utcOffsetMinutes: 60,
      northDegrees: 0,
      ground: true,
    };
    expect(() => validateProject(doc)).not.toThrow();
    Object.assign(doc.lighting!.solarStudy, { future: 1 });
    expect(() => validateProject(doc)).toThrow();
  });
});

describe("unknown fields survive edits that rebuild their object", () => {
  /** A distinct value in each object, so that a copy from another one shows. */
  const mark = (object: object, future: string) =>
    Object.assign(object, { future });

  it("keeps those of a measurement and its anchors", () => {
    const { doc } = fromTheFuture(complete());
    const [m] = doc.measurements!;
    mark(m, "measurement");
    mark(m.anchorA!, "a");
    mark(m.anchorB!, "b");
    const opened = validateProject(doc);
    const before = futures(opened);
    const edited = editDocument(opened, (d) => {
      applyMeasurementEdit(d, { action: "update", id: "m", name: "Ancho" });
      applyMeasurementEdit(d, {
        action: "update",
        id: "m",
        projection: "plan",
        a: { nodeId: "room", point: [0.5, 0, 0] },
      });
    });
    expect(futures(edited)).toEqual(before);
    expect(edited.measurements![0]).toMatchObject({
      name: "Ancho",
      projection: "plan",
      anchorA: { nodeId: "room", point: [0.5, 0, 0] },
    });
    const free = editDocument(edited, (d) => {
      applyMeasurementEdit(d, {
        action: "update",
        id: "m",
        a: { point: [0, 0, 0] },
      });
    });
    expect(json(free.measurements![0])).not.toHaveProperty("anchorA");
    expect(free.measurements![0]).toHaveProperty("future", "measurement");
  });

  /** Two rooms that share a wall with two linked openings. */
  function linkedRooms() {
    const doc = complete();
    const matrix = identity();
    matrix[14] = -4.15;
    doc.nodes.push(node("next", { matrix, roomConfig: json(defaultRoom) }));
    applyWallOpening(doc, "room", { action: "update", id: "door", width: 1 });
    applyWallOpening(doc, "room", {
      action: "insert",
      kind: "window",
      wall: "north",
      offset: 3,
      width: 1,
    });
    return doc;
  }
  function sharedWall() {
    const { doc: marked } = fromTheFuture(json(linkedRooms()));
    for (const { id, roomConfig } of marked.nodes) {
      for (const o of roomConfig?.openings ?? []) {
        mark(o, `${id} ${o.kind}`);
        if (o.leaf) mark(o.leaf, `${id} leaf`);
      }
      for (const ref of roomConfig?.wallRefs ?? [])
        mark(ref, `${id} ${ref.id}`);
    }
    const opened = validateProject(marked);
    const openings = (d: Project, id: string) =>
      d.nodes.find((n) => n.id === id)!.roomConfig!.openings!;
    expect(openings(opened, "next")).toHaveLength(2);
    return { opened, openings };
  }
  it.each(["room", "next"])(
    "keeps those of both faces of an opening edited from %s",
    (room) => {
      const { opened, openings } = sharedWall();
      const { id, leaf } = openings(opened, room)[0];
      const edited = editDocument(opened, (d) => {
        applyWallOpening(d, room, {
          action: "update",
          id,
          width: 1.1,
          leaf: { ...leaf!, angle: 30 },
        });
      });
      expect(futures(edited)).toEqual(futures(opened));
      for (const face of ["room", "next"])
        expect(openings(edited, face)[0]).toMatchObject({
          width: 1.1,
          leaf: { angle: 30 },
        });
    },
  );
  it.each(["room", "next"])(
    "keeps the bake revision of a linked opening edited from %s",
    async (room) => {
      const reopen = (d: Project) => validateProject(json(encodeProject(d)));
      const linked = reopen(linkedRooms());
      const { id, width } = linked.nodes.find((n) => n.id === room)!.roomConfig!
        .openings![0];
      const resize = (d: Project, width: number) =>
        editDocument(d, (draft) => {
          applyWallOpening(draft, room, { action: "update", id, width });
        });
      // The first edit from a room also gives ids to its walls.
      const opened = reopen(resize(linked, width));
      const before = await bakeRevision(opened);
      const wider = resize(opened, width + 0.1);
      const revision = await bakeRevision(wider);
      expect(revision).not.toBe(before);
      expect.soft(await bakeRevision(reopen(wider))).toBe(revision);
      expect.soft(await bakeRevision(resize(wider, width))).toBe(before);
    },
  );
  it("drops the leaf and the link that an opening no longer has", () => {
    const { opened, openings } = sharedWall();
    const edited = editDocument(opened, (d) => {
      applyWallOpening(d, "room", {
        action: "update",
        id: "door",
        kind: "passage",
      });
    });
    for (const face of ["room", "next"]) {
      const [opening] = json(openings(edited, face));
      expect(opening).toHaveProperty("future", `${face} door`);
      expect(opening).not.toHaveProperty("leaf");
    }
    const apart = editDocument(edited, (d) => {
      applyWallOpening(d, "room", {
        action: "update",
        id: "door",
        wall: "south",
      });
    });
    const [opening] = json(openings(apart, "room"));
    expect(opening).toHaveProperty("future", "room door");
    expect(opening).not.toHaveProperty("link");
    expect(opening).not.toHaveProperty("owner");
    expect(openings(apart, "next")).toHaveLength(1);
  });

  it("keeps those of the camera when the view has moved", async () => {
    const { doc } = fromTheFuture(complete());
    Object.assign(doc.camera, { projection: "orthographic", verticalSpan: 6 });
    const opened = validateProject(doc);
    const { target, fov } = opened.camera;
    const plan = { projection: "orthographic" as const, verticalSpan: 9 };
    for (const mode of [{}, plan]) {
      const live: Project["camera"] = {
        position: [1, 2, 3],
        target,
        fov,
        ...mode,
      };
      const setCameraDirty = vi.fn();
      const props = {
        cameraRef: { current: live },
        saveQueue: { current: { enqueue: (run: () => unknown) => run() } },
        setCameraDirty,
        setRecents: vi.fn(),
        setLibrary: vi.fn(),
        setNotice: vi.fn(),
      } as unknown as Parameters<typeof useProjectCommands>[0];
      let commands!: ReturnType<typeof useProjectCommands>;
      renderToString(
        createElement(() => {
          commands = useProjectCommands(props);
          return null;
        }),
      );
      useEditor.setState({ document: opened, saved: opened });
      await commands.autosave();
      expect(stored(doc.id).camera).toEqual({ ...live, future: unknown });
      expect(setCameraDirty).toHaveBeenCalledWith(false);
    }
    useEditor.setState({ document: null, saved: null });
  });
});

describe("saving", () => {
  it("writes version 3 without features when no scenario is a difference", async () => {
    const doc = newProject();
    expect(doc).toMatchObject({ version: 3, requires: [] });
    await saveProject({ ...doc, writerVersion: "0.0.1" });
    expect(stored(doc.id)).toMatchObject({
      version: 3,
      writerVersion: APP_VERSION,
      requires: [],
    });
  });
  it("keeps hashes of scenarios, bakes and scene when migrating 1 and 2", async () => {
    for (const version of [1, 2]) {
      const doc = { ...json(validateProject(complete())), version } as Project;
      const hashes = await Promise.all(doc.snapshots.map(contentHash));
      const bake = await bakeRevision(doc);
      disk.set(doc.id, JSON.stringify(doc));
      await saveProject(await readProject(doc.id));
      expect(stored(doc.id).version).toBe(3);
      const opened = await readProject(doc.id);
      expect(await Promise.all(opened.snapshots.map(contentHash))).toEqual(
        hashes,
      );
      expect(await bakeRevision(opened)).toBe(bake);
    }
  });
  it("produces the same bytes for the same document", async () => {
    const doc = validateProject(complete());
    await saveProject(doc);
    const first = disk.get(doc.id);
    await saveProject(await readProject(doc.id));
    expect(disk.get(doc.id)).toBe(first);
  });
  it("picks the smallest difference and stores unrelated scenarios whole", async () => {
    const doc = newProject();
    doc.resources[asset] = { name: "piece.glb", bytes: 12 };
    const scene = (prefix: string) =>
      Array.from({ length: 20 }, (_, i) => node(`${prefix}${i}`));
    const capture = (id: string, nodes: SceneNode[]) => {
      doc.nodes = nodes;
      doc.snapshots.push({ ...captureScenario(doc, id), id });
    };
    capture("a", scene("a"));
    capture("b", scene("b"));
    capture("a2", [...scene("a").slice(3), node("new")]);
    capture("b2", scene("b").reverse());
    capture("b3", scene("b").slice(1));
    await saveProject(doc);
    const { snapshots } = stored(doc.id);
    expect(snapshots.map((s: { base?: string }) => s.base)).toEqual([
      undefined,
      undefined,
      "a",
      "b",
      "b",
    ]);
    expect(snapshots[2]).toMatchObject({ removed: ["a0", "a1", "a2"] });
    expect(snapshots[4]).toMatchObject({ removed: ["b0"], placed: [] });
    expect((await readProject(doc.id)).snapshots).toEqual(
      validateProject(json(doc)).snapshots,
    );
  });
  it("stores whole a scenario whose difference the format cannot express", async () => {
    const doc = newProject();
    const first = captureScenario(doc, "A"),
      second = captureScenario(doc, "B");
    Object.assign(first, { ["x".repeat(81)]: 1 });
    doc.snapshots = [first, second];
    await saveProject(doc);
    expect(stored(doc.id)).toMatchObject({ requires: [] });
    expect((await readProject(doc.id)).snapshots).toHaveLength(2);
  });
  it("measures what it writes, and refuses a capture that does not fit", async () => {
    const doc = newProject();
    doc.resources[asset] = { name: "piece.glb", bytes: 12 };
    const wide = (letter: string) =>
      Array.from({ length: 40 }, (_, i) => ({
        ...node(`n${i}`),
        future: letter.repeat(LIMITS.documentBytes / 210),
      }));
    doc.nodes = wide("a");
    doc.snapshots = Array.from({ length: 6 }, () => captureScenario(doc, "S"));
    expect(JSON.stringify(doc).length).toBeGreaterThan(LIMITS.documentBytes);
    let open = validateProject(doc);
    await saveProject(open);
    expect(disk.get(doc.id)!.length).toBeLessThan(LIMITS.documentBytes / 2);
    const capture = (d: Project) =>
      void d.snapshots.push(captureScenario(d, "S"));
    for (const letter of ["b", "c", "d"])
      open = editDocument(open, (d) => {
        d.nodes = wide(letter);
        capture(d);
      });
    expect(() =>
      editDocument(open, (d) => {
        d.nodes = wide("e");
        capture(d);
      }),
    ).toThrow(/demasiado grande/);
    const over = { ...open, future: "x".repeat(LIMITS.documentBytes) };
    await expect(saveProject(over)).rejects.toThrow(/demasiado grande/);
  });
});

describe("affine rows repaired while editing", () => {
  it("reach the live document, so saving changes no hash", async () => {
    const opened = validateProject(complete());
    const imported = node("imported");
    imported.matrix[15] = 1 - 2 ** -24;
    const live = editDocument(opened, (d) => void d.nodes.push(imported));
    expect(live.nodes.at(-1)!.matrix).toEqual(identity());
    expect(live.nodes[0]).toBe(opened.nodes[0]);
    await saveProject(live);
    const saved = await readProject(live.id);
    expect(await bakeRevision(live)).toBe(await bakeRevision(saved));
    expect(json(live.nodes)).toEqual(saved.nodes);

    const moved = editDocument(live, (d) => {
      d.nodes[0].matrix[12] = 1;
      d.nodes[0].matrix[15] = 1 - 2 ** -24;
    });
    expect(moved.nodes[0].matrix[15]).toBe(1);
    expect(moved.architecture).toEqual(validateProject(moved).architecture);
    expect(moved.nodes[1]).toBe(live.nodes[1]);
    await invoke("portable_save", { document: moved });
    expect(stored("portable_save").nodes[0].matrix[15]).toBe(1);
  });
});

describe("publishing", () => {
  // GLTFExporter reads its buffers with the browser's FileReader.
  class Reader {
    result?: ArrayBuffer;
    onloadend?: () => void;
    readAsArrayBuffer(blob: Blob) {
      void blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.();
      });
    }
  }
  it("leaves out every unknown field, and keeps the bake", async () => {
    vi.stubGlobal("FileReader", Reader);
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
    const glb = await exportGLB(root);
    const hash = await sha256(glb);
    const source = complete(hash);
    for (const n of [source, ...source.snapshots].flatMap((s) => s.nodes)) {
      n.asset = hash;
      for (const material of Object.values(n.materials)) delete material.maps;
    }
    const { doc } = fromTheFuture(source, hash);
    const open = validateProject(doc);
    open.bake!.revision = await bakeRevision(open);
    const original = JSON.stringify(open);
    const cache = new AssetCache(async () => glb);
    const { manifest, bytes } = await publication(open, cache, {
      scenarios: true,
      commercialStudio: "Taller",
    });
    const { scene } = manifest;
    expect(scene).toMatchObject({
      version: 3,
      lighting: { exposure: 1, environment: { preset: "day" } },
      views: [{ id: "view" }],
      options: [{ id: "option" }],
      zones: [{ id: "zone" }],
      lights: [{ id: "lamp" }],
      measurements: [{ id: "m" }],
      snapshots: [{ label: "Actual" }, { label: "Reforma" }],
    });
    expect(scene.nodes.some((n) => n.roomConfig?.openings?.length)).toBe(true);
    expect(scene.bake?.asset).toBe(hash);
    expect(JSON.stringify(manifest)).not.toMatch(/future|gusts/);
    expect(new TextDecoder().decode(bytes)).not.toMatch(/future|gusts/);
    expect(JSON.stringify(open)).toBe(original);
    vi.unstubAllGlobals();
  });
});
