import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DocumentFormatError,
  FEATURES,
  LIMITS,
  fileIdSchema,
  hashSchema,
  localIdSchema,
  lostFields,
  matrixSchema,
  requiresSchema,
  writerVersionSchema,
} from "../packages/document/format";
import {
  identity,
  knownFields,
  newProject,
  scenarioDeltaSchema,
  validateProject,
  type Option,
  type Project,
  type SceneNode,
} from "../packages/document";
import { bakeRevision } from "../packages/document/bake";
import { contentHash } from "../packages/document/client-choice";
import {
  captureScenario,
  encodeProject,
  type Scenario,
} from "../packages/document/scenarios";
import { APP_VERSION } from "../packages/document/version";

const contract = readFileSync("docs/DOCUMENT_FORMAT_V3_ES.md", "utf8");
/** The JSON blocks that the TypeScript and Rust tests share. */
function published(name: string) {
  const block = contract
    .split(`<!-- ${name} -->`)[1]
    ?.match(/^\s*```json\s([\s\S]*?)```/);
  if (!block) throw Error(`Missing ${name} in the contract`);
  return JSON.parse(block[1]);
}

const hash = "a".repeat(64);
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const bytes = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).length;
function node(id: string, extra: Partial<SceneNode> = {}): SceneNode {
  return {
    id,
    parentId: null,
    name: id,
    asset: hash,
    path: "",
    matrix: identity(),
    visible: true,
    published: true,
    locked: false,
    materials: {},
    ...extra,
  };
}
function option(id: string, values = 2): Option {
  return {
    id,
    label: "Acabado",
    nodeId: "a",
    slot: 0,
    kind: "color",
    initial: "v0",
    published: true,
    values: Array.from({ length: values }, (_, i) => ({
      id: `v${i}`,
      label: `Valor ${i}`,
    })),
  };
}
function project(nodes = [node("a"), node("b"), node("c")]): Project {
  const doc = newProject("Contrato");
  doc.resources[hash] = { name: "piece.glb", bytes: 12 };
  doc.nodes = nodes;
  return doc;
}
/** What a version 3 writer puts on disk around the same content. */
const stored = (doc: Project, extra: object = {}) => ({
  ...json(doc),
  version: 3,
  writerVersion: "1.6.0",
  requires: [] as string[],
  ...extra,
});
/** What the released builds wrote. */
const released = (doc: Project, version = 2) => ({
  ...json(doc),
  version,
  writerVersion: undefined,
  requires: undefined,
});
function refusal(input: unknown) {
  try {
    validateProject(input);
  } catch (error) {
    if (error instanceof DocumentFormatError)
      return { code: error.code, details: error.details };
    throw error;
  }
  return "opened";
}

type Delta = ReturnType<typeof scenarioDeltaSchema.parse>;
const same = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);
/** JSON does not store undefined, so an undefined section is an absent one. */
const sections = (scenario: Scenario) =>
  new Map<string, unknown>(
    Object.entries(scenario).filter(
      ([key, value]) =>
        !["id", "label", "created", "nodes"].includes(key) &&
        value !== undefined,
    ),
  );
/** Reference encoder of the contract: a node stays in place if it equals the
 * one in the base and comes after the last one that stayed. */
function encode(base: Scenario, scenario: Scenario): Delta {
  const before = new Map(base.nodes.map((n, i) => [n.id, i]));
  const present = new Set(scenario.nodes.map((n) => n.id));
  const placed: Delta["placed"] = [];
  let last = -1;
  scenario.nodes.forEach((n, at) => {
    const index = before.get(n.id) ?? -1;
    if (index > last && same(base.nodes[index], n)) last = index;
    else placed.push({ at, node: n });
  });
  const { id, label, created } = scenario;
  const inherited = sections(base),
    own = sections(scenario);
  return {
    id,
    label,
    created,
    base: base.id,
    omitted: [...inherited.keys()].filter((key) => !own.has(key)),
    removed: base.nodes.flatMap((n) => (present.has(n.id) ? [] : [n.id])),
    placed,
    ...Object.fromEntries(
      [...own].filter(([key, value]) => !same(inherited.get(key), value)),
    ),
  };
}
/** The first scenario complete and the rest as differences from it. */
function withDeltas(doc: Project) {
  const [first, ...rest] = doc.snapshots;
  return json(
    stored(
      { ...doc, snapshots: [] },
      {
        requires: ["scenario-deltas"],
        snapshots: [first, ...rest.map((s) => encode(first, s))],
      },
    ),
  );
}

describe("contract table shared with Rust", () => {
  it("publishes the limits, features and reserved keys of the code", () => {
    const { limits, features, reservedKeys } = published("format-table");
    expect(limits).toEqual(LIMITS);
    expect(features).toEqual(FEATURES);
    for (const key of reservedKeys) {
      expect(fileIdSchema.safeParse(key).success, key).toBe(false);
      expect(localIdSchema.safeParse(key).success, key).toBe(false);
    }
  });
  it("reaches the published verdict for identifiers, hashes and envelope", () => {
    const vectors = published("format-vectors");
    const schemas = {
      fileId: fileIdSchema,
      localId: localIdSchema,
      hash: hashSchema,
      writerVersion: writerVersionSchema,
      requires: requiresSchema,
    };
    for (const [name, schema] of Object.entries(schemas)) {
      for (const value of vectors[name].valid)
        expect(schema.safeParse(value).success, `${name} ${value}`).toBe(true);
      for (const value of vectors[name].invalid)
        expect(schema.safeParse(value).success, `${name} ${value}`).toBe(false);
    }
    for (const [schema, length] of [
      [fileIdSchema, LIMITS.fileIdLength],
      [localIdSchema, LIMITS.localIdLength],
    ] as const) {
      expect(schema.safeParse("a".repeat(length)).success).toBe(true);
      expect(schema.safeParse("a".repeat(length + 1)).success).toBe(false);
    }
  });
  it("keeps, repairs or refuses the published affine rows", () => {
    const { affineRow } = published("format-vectors");
    const matrix = ([x, y, z, w]: number[]) =>
      identity().map((v, i) =>
        i === 3 ? x : i === 7 ? y : i === 11 ? z : i === 15 ? w : v,
      );
    for (const row of affineRow.kept)
      expect(matrixSchema.parse(matrix(row))).toEqual(matrix(row));
    for (const row of affineRow.repaired)
      expect(matrixSchema.parse(matrix(row))).toEqual(identity());
    for (const row of affineRow.invalid)
      expect(matrixSchema.safeParse(matrix(row)).success, `${row}`).toBe(false);
  });
  it("needs a finite determinant that reaches the threshold", () => {
    const { determinant } = published("format-vectors");
    const accepts = (matrix: number[]) =>
      matrixSchema.safeParse(matrix).success;
    const scaled = (x: number) => identity().map((v, i) => (i === 0 ? x : v));
    for (const x of determinant.valid) expect(accepts(scaled(x)), x).toBe(true);
    for (const x of determinant.invalid)
      expect(accepts(scaled(x)), x).toBe(false);
    // Finite elements whose determinant is NaN, and infinite.
    expect(accepts(identity().map((v, i) => (i % 4 === 3 ? v : 1e200)))).toBe(
      false,
    );
    expect(accepts(identity().map((v, i) => (i < 15 ? v * 1e200 : v)))).toBe(
      false,
    );
  });
});

describe("limits applied by validateProject", () => {
  const many = <T>(n: number, make: (i: number) => T) =>
    Array.from({ length: n }, (_, i) => make(i));
  const cases: [string, number, (n: number, doc: Project) => void][] = [
    [
      "nodes",
      LIMITS.nodes,
      (n, d) => (d.nodes = many(n, (i) => node(`n${i}`))),
    ],
    [
      "ancestors",
      LIMITS.ancestors,
      (n, d) =>
        (d.nodes = many(n + 1, (i) =>
          node(`n${i}`, { parentId: i ? `n${i - 1}` : null }),
        )),
    ],
    [
      "options",
      LIMITS.options,
      (n, d) => (d.options = many(n, (i) => option(`o${i}`))),
    ],
    [
      "option values",
      LIMITS.maxVariants,
      (n, d) => (d.options = [option("o", n)]),
    ],
    [
      "scenarios",
      LIMITS.scenarios,
      (n, d) =>
        (d.snapshots = many(n, (i) => ({
          ...captureScenario(d, "S"),
          id: `s${i}`,
        }))),
    ],
    [
      "levels",
      LIMITS.levels,
      (n, d) =>
        (d.levels = many(n, (i) => ({
          id: `level-${i}.5`,
          name: "Planta",
          elevation: i,
        }))),
    ],
    [
      "zones",
      LIMITS.zones,
      (n, d) =>
        (d.zones = many(n, (i) => ({
          id: `z${i}`,
          name: "Zona",
          roomIds: ["a"],
        }))),
    ],
    ["asset bytes", LIMITS.assetBytes, (n, d) => (d.resources[hash].bytes = n)],
  ];
  it.each(cases)("%s", (_name, limit, fill) => {
    const at = (n: number) => {
      const doc = project();
      fill(n, doc);
      return () => validateProject(doc);
    };
    expect(at(limit)).not.toThrow();
    expect(at(limit + 1)).toThrow();
  });
  it("needs at least two option values", () => {
    const doc = project();
    doc.options = [option("o", LIMITS.minVariants - 1)];
    expect(() => validateProject(doc)).toThrow();
  });
  it("refuses the identifiers that the desktop store refuses", () => {
    const rename = {
      project: (d: Project) => (d.id = "piso.1"),
      node: (d: Project) => (d.nodes[0].id = "mesa:1"),
      option: (d: Project) => (d.options = [option("tela/azul")]),
      scenario: (d: Project) =>
        (d.snapshots = [{ ...captureScenario(d, "S"), id: "s.1" }]),
    };
    for (const [name, change] of Object.entries(rename)) {
      const doc = project();
      change(doc);
      expect(() => validateProject(doc), name).toThrow();
    }
  });
  it("refuses a scenario whose resources the project does not have", () => {
    const doc = project();
    const scenario = captureScenario(doc, "S");
    scenario.resources!["b".repeat(64)] = { name: "gone.glb", bytes: 1 };
    doc.snapshots = [scenario];
    expect(() => validateProject(doc)).toThrow(/recursos de escenario/);
    scenario.resources = {
      [hash]: { name: "piece.glb", bytes: LIMITS.assetBytes + 1 },
    };
    expect(() => validateProject(doc)).toThrow(/assetBytes|209715200|Too big/);
  });
  it("bounds the envelope", () => {
    const names = (n: number) => Array.from({ length: n }, (_, i) => `f${i}`);
    expect(requiresSchema.safeParse(names(64)).success).toBe(true);
    expect(requiresSchema.safeParse(names(65)).success).toBe(false);
    expect(requiresSchema.safeParse(["a".repeat(64)]).success).toBe(true);
    expect(requiresSchema.safeParse(["a".repeat(65)]).success).toBe(false);
    const writer = (n: number) => `1.6.0-${"a".repeat(n - 6)}`;
    expect(writerVersionSchema.safeParse(writer(64)).success).toBe(true);
    expect(writerVersionSchema.safeParse(writer(65)).success).toBe(false);
  });
  it.each(["toString", "valueOf", "hasOwnProperty"])(
    "accepts the option id %s without a selection",
    (id) => {
      const doc = project();
      doc.options = [option(id)];
      expect(validateProject(doc).options[0].id).toBe(id);
      doc.selections[id] = "ghost";
      expect(() => validateProject(doc)).toThrow("Selección inválida");
    },
  );
  it("demands a stored resource for every texture, known or not", () => {
    const using = (maps: object) => {
      const doc = project();
      doc.nodes[0].materials = { "0": { maps } };
      return () => validateProject(json(doc));
    };
    expect(using({ color: hash, height: hash })).not.toThrow();
    for (const value of ["toString", [hash], { hash }, null])
      expect(using({ height: value })).toThrow("Falta una textura");
  });
});

describe("versions 1 and 2", () => {
  it.each([1, 2])("migrates %i to 3 with its envelope", (version) => {
    const doc = project();
    const opened = validateProject(released(doc, version));
    expect(opened).toMatchObject({
      version: 3,
      writerVersion: APP_VERSION,
      requires: [],
    });
    expect(opened).toEqual(validateProject(doc));
  });
  it("keeps the unknown fields that a newer build may have left", () => {
    const doc = { ...released(project()), future: 1 };
    expect(validateProject(doc)).toHaveProperty("future", 1);
  });
  it("cannot hold differences", () => {
    const doc = project();
    doc.snapshots = [captureScenario(doc, "S")];
    const opens = (extra: object) => () =>
      validateProject({
        ...released(doc),
        requires: ["scenario-deltas"],
        snapshots: [{ ...json(doc.snapshots[0]), ...extra }],
      });
    expect(opens({})).not.toThrow();
    expect(opens({ base: "s" })).toThrow();
    expect(opens({ placed: [] })).toThrow();
  });
  it("leaves the matrices of saved projects untouched, so bakes stay valid", async () => {
    const doc = project();
    // Typical residue of inverting a parent matrix in float64.
    doc.nodes[0].matrix[15] = 1 - 2 ** -53;
    doc.snapshots = [captureScenario(doc, "S")];
    const [bake, scene] = [
      await bakeRevision(doc),
      await contentHash(doc.snapshots[0]),
    ];
    const opened = validateProject(released(doc));
    expect(opened.nodes[0].matrix[15]).toBe(1 - 2 ** -53);
    expect(await bakeRevision(opened)).toBe(bake);
    expect(await contentHash(opened.snapshots[0])).toBe(scene);
  });
  it("rewrites a float32 affine row that the store would refuse", () => {
    const doc = project();
    doc.nodes[0].matrix[15] = 1 - 2 ** -24;
    const opened = validateProject(doc);
    expect(opened.nodes[0].matrix).toEqual(identity());
    expect(doc.nodes[0].matrix[15]).toBe(1 - 2 ** -24);
  });
});

describe("downgrade refusal", () => {
  it("opens a version 3 document that uses nothing unknown", () => {
    const doc = project();
    const opened = validateProject(stored(doc));
    expect(opened.version).toBe(3);
    expect(opened.writerVersion).toBe("1.6.0");
    expect(opened).toEqual({
      ...validateProject(released(doc)),
      writerVersion: "1.6.0",
    });
    // Opening, editing and validating again never lowers the version.
    expect(validateProject(opened)).toEqual(opened);
  });
  it.each([
    ["a later version", { version: 4 }, "version", ["4"]],
    ["a huge version", { version: 1e300 }, "version", ["1e+300"]],
    [
      "unknown features",
      { requires: ["scenario-deltas", "wall-graph", "tone-mapping-filmic"] },
      "requires",
      ["wall-graph", "tone-mapping-filmic"],
    ],
    [
      "another format",
      { format: "atelier-publication" },
      "invalid",
      ["format"],
    ],
    ["a fractional version", { version: 2.5 }, "invalid", ["version"]],
    [
      "a missing writer",
      { writerVersion: undefined },
      "invalid",
      ["writerVersion"],
    ],
    [
      "a missing feature list",
      { requires: undefined },
      "invalid",
      ["requires"],
    ],
    [
      "a malformed writer",
      { writerVersion: "v1.6" },
      "invalid",
      ["writerVersion"],
    ],
  ])("refuses %s", (_name, change, code, details) => {
    expect(refusal(stored(project(), change))).toEqual({ code, details });
  });
  it("honours requires in any version", () => {
    expect(refusal({ ...released(project()), requires: ["wall-graph"] })).toEqual({
      code: "requires",
      details: ["wall-graph"],
    });
  });
  it("names the cause in the message", () => {
    expect(() =>
      validateProject(stored(project(), { requires: ["wall-graph"] })),
    ).toThrow(/versión no compatible.*wall-graph/);
  });
  it("names at most eight causes, and keeps them all as details", () => {
    const names = Array.from({ length: 9 }, (_, i) => `cause-${i}`);
    const error = new DocumentFormatError("requires", names);
    expect(error.message).toMatch(/cause-7$/);
    expect(error.details).toEqual(names);
  });
});

describe("unknown fields", () => {
  const environment = {
    preset: "day" as const,
    sunIntensity: 1,
    sunAzimuth: 0,
    sunElevation: 40,
    sunKelvin: 5500,
    ambient: 0.4,
    reflections: 0.3,
  };
  const rich = () => {
    const doc = project();
    doc.nodes[1].materials = { "0": { color: "#aabbcc", maps: {} } };
    doc.lighting = { background: "auto", exposure: 1, environment };
    doc.options = [option("o")];
    doc.snapshots = [captureScenario(doc, "S")];
    return stored(doc);
  };
  type Rich = ReturnType<typeof rich>;
  const levels: [string, (doc: Rich) => object][] = [
    ["weather", (d) => d],
    ["nodes.*.weather", (d) => d.nodes[2]],
    ["nodes.*.materials.0.weather", (d) => d.nodes[1].materials["0"]],
    [
      "nodes.*.materials.0.maps.weather",
      (d) => d.nodes[1].materials["0"].maps!,
    ],
    ["lighting.weather", (d) => d.lighting!],
    ["lighting.environment.weather", (d) => d.lighting!.environment!],
    ["options.*.weather", (d) => d.options[0]],
    ["options.*.values.*.weather", (d) => d.options[0].values[1]],
    [`resources.${hash}.weather`, (d) => d.resources[hash]],
    ["camera.weather", (d) => d.camera],
    ["snapshots.*.weather", (d) => d.snapshots[0]],
    ["snapshots.*.nodes.*.weather", (d) => d.snapshots[0].nodes[0]],
  ];
  it.each(levels)("keeps %s, and reports it where it is dropped", (path, level) => {
    const doc = rich();
    const weather = path.includes(".maps.") ? hash : { wind: 3 };
    Object.assign(level(doc), { weather });
    const opened = validateProject(doc);
    expect(level(opened as Rich)).toHaveProperty("weather", weather);
    expect(lostFields(doc, knownFields(opened))).toEqual([path]);
  });
  it.each([null, false, 0, ""])("counts %j as a lost value", (value) => {
    expect(lostFields({ a: { b: value } }, { a: {} })).toEqual(["a.b"]);
    expect(lostFields({ a: [value] }, { a: [value] })).toEqual([]);
  });
  it("does not mistake an inherited name for a kept field", () => {
    expect(lostFields({ toString: 1 }, {})).toEqual(["toString"]);
    const doc = rich();
    Object.assign(doc.nodes[0], { toString: 1 });
    expect(Object.hasOwn(validateProject(doc).nodes[0], "toString")).toBe(true);
  });
  it("reports broken content before unknown fields", () => {
    const doc = Object.assign(rich(), { weather: 1 });
    doc.nodes[0].parentId = "ghost";
    expect(() => validateProject(doc)).toThrow("Padre inexistente");
  });
  it("reports each field once, whatever the number of objects", () => {
    const doc = rich();
    for (const n of doc.nodes) Object.assign(n, { weather: 1, season: 2 });
    expect(lostFields(doc, knownFields(validateProject(doc)))).toEqual([
      "nodes.*.weather",
      "nodes.*.season",
    ]);
  });
  it("does not count undefined, which JSON never stores", () => {
    expect(lostFields({ a: undefined, b: null }, { b: null })).toEqual([]);
  });
  describe.each(["__proto__", "constructor", "prototype"])("key %s", (key) => {
    const places: [string, string][] = [
      ["{", key],
      ['"weather":{', `nodes.*.weather.${key}`],
      ['"nodes":[{', `nodes.*.${key}`],
      ['"environment":{', `snapshots.*.lighting.environment.${key}`],
    ];
    // Only JSON.parse creates an own __proto__, as reading a file does.
    const inject = (doc: object, at: string) =>
      JSON.parse(
        JSON.stringify(doc).replace(at, `${at}"${key}":{"polluted":true},`),
      );
    it.each(places)("is refused in version 3 after %s", (at, path) => {
      const doc = rich();
      Object.assign(doc.nodes[0], { weather: { wind: 3 } });
      expect(refusal(inject(doc, at))).toEqual({
        code: "invalid",
        details: [path],
      });
    });
    it("is not a resource hash either", () => {
      const doc = inject(rich(), '"resources":{');
      expect(() => validateProject(doc)).toThrow();
    });
    it("is refused even where parsing keeps unknown fields", () => {
      const doc = inject({ a: 1 }, "{");
      expect(() => lostFields(doc, doc)).toThrow(DocumentFormatError);
    });
    it("never reaches a version 2 document in memory", () => {
      const source = project();
      Object.assign(source.nodes[0], { weather: { wind: 3 } });
      const doc = inject(
        inject(released(source), '"nodes":[{'),
        '"weather":{',
      );
      const opened = validateProject(doc);
      expect(Object.keys(opened.nodes[0])).not.toContain(key);
      expect(opened.nodes[0]).not.toHaveProperty("polluted");
      expect(opened.nodes[0]).toHaveProperty("weather", { wind: 3 });
      expect(JSON.stringify(encodeProject(opened))).not.toContain("polluted");
      const chosen = JSON.stringify({
        ...released(project()),
        selections: { o: "v" },
      });
      const selections = JSON.parse(chosen.replace('"o":"v"', `"${key}":"v"`));
      if (key === "__proto__")
        expect(validateProject(selections).selections).toEqual({});
      else expect(() => validateProject(selections)).toThrow();
    });
  });
});

describe("scenarios stored as differences", () => {
  const moved = (x: number) => {
    const matrix = identity();
    matrix[12] = x;
    return matrix;
  };
  /** Ten nodes and three scenarios that reorder, edit, add and remove. */
  const variants = () => {
    const doc = project(Array.from({ length: 10 }, (_, i) => node(`n${i}`)));
    doc.options = [{ ...option("o"), nodeId: "n0" }];
    doc.lighting = { background: "#112233", exposure: 1 };
    const first = captureScenario(doc, "Actual");
    const second = json(first);
    Object.assign(second, { id: "second", label: "Reformado" });
    second.nodes.splice(4, 1);
    second.nodes[1].matrix = moved(2);
    second.nodes.splice(6, 0, node("extra", { parentId: "n0" }));
    second.nodes.push(node("last"));
    second.nodes.unshift(...second.nodes.splice(8, 1));
    second.selections = { o: "v1" };
    const third = json(first);
    Object.assign(third, { id: "third", label: "Sin luces" });
    delete third.lighting;
    third.lights = [];
    third.nodes = [];
    third.options = [];
    doc.snapshots = [first, second, third];
    // The live scene moves on: no difference depends on it.
    doc.nodes = [node("n0", { matrix: moved(9) })];
    return doc;
  };
  it("restores every scenario exactly, order and absences included", async () => {
    const doc = variants();
    const compact = withDeltas(doc);
    expect(compact.snapshots[1]).toMatchObject({
      base: doc.snapshots[0].id,
      removed: ["n4"],
      selections: { o: "v1" },
    });
    expect(compact.snapshots[1]).not.toHaveProperty("lighting");
    expect(compact.snapshots[2]).toMatchObject({ omitted: ["lighting"] });
    const opened = validateProject(json(compact));
    const complete = validateProject(json(doc));
    expect(opened.snapshots).toEqual(complete.snapshots);
    expect(opened.snapshots[2]).not.toHaveProperty("lighting");
    expect(opened.requires).toEqual([]);
    for (const [i, snapshot] of doc.snapshots.entries())
      expect(await contentHash(opened.snapshots[i])).toBe(
        await contentHash(snapshot),
      );
  });
  it("needs only the two scenarios to compute the inverse", () => {
    const doc = variants();
    const [first, second] = doc.snapshots;
    doc.snapshots = [second, first];
    expect(validateProject(withDeltas(doc)).snapshots).toEqual(
      validateProject(doc).snapshots,
    );
  });
  it("allows several complete scenarios as bases", () => {
    const doc = variants();
    const [first, second, third] = json(doc).snapshots;
    const opened = validateProject(
      stored(doc, {
        requires: ["scenario-deltas"],
        snapshots: [first, second, encode(second, third)],
      }),
    );
    expect(opened.snapshots).toEqual(validateProject(doc).snapshots);
  });
  const broken: [string, (snapshots: Delta[]) => void][] = [
    ["a base that does not exist", ([, d]) => (d.base = "ghost")],
    ["a base stored later", (all) => all.reverse()],
    ["removing a node the base lacks", ([, d]) => d.removed.push("ghost")],
    ["removing a node twice", ([, d]) => d.removed.push(d.removed[0])],
    ["a position past the end", ([, d]) => (d.placed.at(-1)!.at = 40)],
    ["positions out of order", ([, d]) => d.placed.reverse()],
    ["a repeated position", ([, d]) => (d.placed[1].at = d.placed[0].at)],
    ["omitting a section the base lacks", ([, d]) => d.omitted.push("bake")],
    [
      "a section both omitted and present",
      ([, d]) => d.omitted.push("selections"),
    ],
    [
      "omitting the nodes",
      ([, d]) => d.omitted.push("nodes"),
    ],
    [
      "omitting the selections, which every scenario has",
      ([, d]) => {
        delete d.selections;
        d.omitted.push("selections");
      },
    ],
    ["omitting a section twice", ([, , d]) => d.omitted.push(d.omitted[0])],
  ];
  it.each(broken)("refuses %s", (_name, damage) => {
    const doc = withDeltas(variants());
    damage(doc.snapshots as unknown as Delta[]);
    expect(refusal(doc)).toMatchObject({ code: "invalid" });
  });
  it("refuses complete nodes next to a base", () => {
    const doc = withDeltas(variants());
    Object.assign(doc.snapshots[1], { nodes: [] });
    expect(() => validateProject(doc)).toThrow();
  });
  it("agrees with the encoder of the application", () => {
    const doc = variants();
    const written = json(encodeProject(doc));
    expect(written.requires).toEqual(["scenario-deltas"]);
    expect(validateProject(written).snapshots).toEqual(
      validateProject(doc).snapshots,
    );
    const [first, second] = validateProject(doc).snapshots;
    expect(written.snapshots[1]).toEqual(json(encode(first, second)));
  });
  it("refuses a base that is itself a difference", () => {
    const doc = variants();
    const [first, second, third] = json(doc).snapshots;
    const chain = [first, encode(first, second), encode(second, third)];
    const input = { requires: ["scenario-deltas"], snapshots: chain };
    expect(refusal(stored(doc, input))).toEqual({
      code: "invalid",
      details: ["snapshots.third"],
    });
  });
  it("refuses a difference that requires does not announce", () => {
    expect(refusal({ ...withDeltas(variants()), requires: [] })).toMatchObject({
      code: "invalid",
    });
  });
  it("checks the restored scenario like any other", () => {
    const doc = withDeltas(variants());
    const [, second] = doc.snapshots as unknown as Delta[];
    second.placed.at(-1)!.node.parentId = "n4";
    expect(() => validateProject(doc)).toThrow("Padre inexistente");
    second.placed.at(-1)!.node = json(second.placed[0].node);
    expect(() => validateProject(doc)).toThrow("nodo duplicados");
  });
  it("bounds every list of a difference", () => {
    const delta = withDeltas(variants()).snapshots[1] as unknown as Delta;
    const with_ = (change: Partial<Delta>) =>
      scenarioDeltaSchema.safeParse({ ...delta, ...change }).success;
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `n${i}`);
    expect(with_({})).toBe(true);
    expect(with_({ removed: ids(LIMITS.nodes) })).toBe(true);
    expect(with_({ removed: ids(LIMITS.nodes + 1) })).toBe(false);
    expect(with_({ removed: ["a/b"] })).toBe(false);
    expect(with_({ base: "a.b" })).toBe(false);
    const placed = ids(LIMITS.nodes + 1).map((id, at) => ({
      at,
      node: node(id),
    }));
    expect(with_({ placed: placed.slice(1) })).toBe(true);
    expect(with_({ placed })).toBe(false);
    expect(with_({ placed: [{ at: -1, node: node("x") }] })).toBe(false);
    expect(with_({ omitted: Array(33).fill("bake") })).toBe(false);
  });
  it("stores 5000 nodes with 12 scenarios, which complete copies cannot", () => {
    const uuid = (i: number) =>
      `${i.toString(16).padStart(8, "0")}-9f1c-4a7e-b2d3-5c6e7f8a9b0c`;
    const doc = project(
      Array.from({ length: 5000 }, (_, i) =>
        node(uuid(i), {
          parentId: i ? uuid(Math.floor(i / 12)) : null,
          name: `Elemento ${i}`,
          path: `0/${Math.floor(i / 12)}/${i % 12}`,
          sourceNode: i,
          sourceKind: "Mesh",
          matrix: moved(i % 3 ? 0 : Math.sin(i)),
        }),
      ),
    );
    const first = captureScenario(doc, "Propuesta");
    doc.snapshots = Array.from({ length: LIMITS.scenarios }, (_, s) => ({
      ...first,
      id: `s${s}`,
      // Each proposal moves a different twelfth of the model.
      nodes: first.nodes.map((n, i) =>
        i % LIMITS.scenarios === s ? { ...n, matrix: moved(s + 1) } : n,
      ),
    }));
    expect(bytes(doc)).toBeGreaterThan(LIMITS.documentBytes);
    const compact = json(encodeProject(doc));
    expect(bytes(compact)).toBeLessThan(LIMITS.documentBytes / 2);
    const opened = validateProject(compact);
    expect(opened.snapshots).toHaveLength(LIMITS.scenarios);
    expect(opened.snapshots[11].nodes).toEqual(doc.snapshots[11].nodes);
  }, 60000);
});
