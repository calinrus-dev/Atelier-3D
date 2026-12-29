import { readFileSync } from "node:fs";
import { freeze } from "immer";
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from "three";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  CommandError,
  createRegistry,
  defineCommand,
  type Caller,
  type Command,
  type Job,
} from "../packages/scene-core/commands";
import {
  applyEditorTransaction,
  editorCommands,
  transactionSchema,
} from "../packages/scene-core/automation";
import { validatePlacement } from "../packages/scene-core/constraints";
import { liveEditActionSchema } from "../packages/scene-core/live-edit";
import {
  defaultRoom,
  lightingSchema,
  newProject,
  validateProject,
  type Project,
  type SceneNode,
} from "../packages/document";
import { environments } from "../packages/document/environment";
import { editSceneSchema } from "../apps/desktop/src/agent/scene-tool-schema";
import { useEditor } from "../apps/desktop/src/store";

type Code = CommandError["code"];
const hash = "a".repeat(64);
/** Two loose pieces, a locked one, a set with two parts and a room. */
function fixture() {
  const doc = newProject("Contrato"),
    scene = new Map<string, Object3D>();
  doc.resources[hash] = { name: "piece.glb", bytes: 12 };
  const add = (id: string, x: number, extra: Partial<SceneNode> = {}) => {
    const object = extra.roomConfig
      ? new Group()
      : new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
    object.matrixAutoUpdate = false;
    object.matrix.makeTranslation(x, 0.5, 0);
    scene.get(extra.parentId ?? "")?.add(object);
    object.updateMatrixWorld(true);
    scene.set(id, object);
    doc.nodes.push({
      id,
      parentId: null,
      name: id,
      asset: hash,
      path: "",
      matrix: object.matrix.toArray(),
      visible: true,
      published: true,
      locked: false,
      materials: {},
      ...extra,
    });
  };
  add("sofa", 0, { catalogId: "sofa" });
  add("table", 3, { catalogId: "table" });
  add("fixed", 6, { catalogId: "fixed", locked: true });
  add("set", 10);
  add("part", 2, { parentId: "set" });
  add("other", 4, { parentId: "set" });
  add("room", 20, { roomConfig: { ...defaultRoom } });
  // Every branch is frozen, so an edit of the caller's document would throw.
  const base = freeze(validateProject(doc), true);
  const host = (caller: Partial<Caller> = {}) => ({
    scope: "author" as const,
    ...caller,
    scene,
    checkPlacement: (matrices: Record<string, number[]>) =>
      validatePlacement(base, scene, matrices),
  });
  return { doc: base, scene, host };
}
const node = (doc: Project, id: string) => doc.nodes.find((n) => n.id === id)!;
const x = (doc: Project, id: string) => node(doc, id).matrix[12];
const call = (command: string, input: object) => ({ command, input });
const rename = (id: string, name = "Nuevo") =>
  call("object.rename", { id, name });
const move = (id: string, metres: number, extra: object = {}) =>
  call("object.move", {
    id,
    delta: [metres, 0, 0],
    unit: "m",
    space: "world",
    ...extra,
  });
const turn = (id: string, extra: object = { yaw: 90 }) =>
  call("object.transform", { id, ...extra });
const dress = (id: string, value: object, slot = 0) =>
  call("material.set", { id, slot, value });
function refusal(action: () => unknown) {
  try {
    action();
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    const { code, message, details, at } = error;
    return { code, message, details: [...details], at };
  }
  return "accepted";
}
/** toMatchObject lets any text pass where it is given a regular expression. */
const text = (expected: string | RegExp) =>
  typeof expected === "string" ? expected : expect.stringMatching(expected);
/** A document command for one test. */
const editing = (id: string, edit: (draft: Project) => string[]) =>
  defineCommand({
    id,
    version: 1,
    scope: "author",
    effect: "document",
    input: z.strictObject({}),
    units: {},
    edit,
  });

/** A surface with the three effects, and what they have changed outside. */
function surface() {
  const state = { mode: "scene", started: 0 };
  const { prepare, run } = createRegistry([
    ...editorCommands.commands,
    defineCommand({
      id: "view.mode.set",
      version: 2,
      scope: "visitor",
      effect: "session",
      input: z.strictObject({ mode: z.enum(["scene", "plan"]) }),
      units: {},
      unavailable: (doc, { mode }, { scope }) => {
        if (mode === "plan" && !doc.nodes.length) return `Nada para ${scope}`;
      },
      run: ({ mode }) => {
        state.mode = mode;
      },
    }),
    defineCommand({
      id: "render.photo.start",
      version: 1,
      scope: "author",
      effect: "job",
      input: z.strictObject({ samples: z.number().int().positive() }),
      units: {},
      run: ({ samples }, { onJob }) => {
        const job = {
          id: `job-${++state.started}`,
          command: "render.photo.start",
          revision: "r1",
        };
        onJob?.({ ...job, status: "done", result: samples });
        return { ...job, status: "running", progress: 0 };
      },
    }),
  ]);
  return { state, prepare, run };
}

describe("registration", () => {
  it("describes the four operations of a transaction as commands", () => {
    expect(
      editorCommands.commands.map(({ id, version, scope, effect }) => [
        id,
        version,
        scope,
        effect,
      ]),
    ).toEqual([
      ["object.rename", 1, "author", "document"],
      ["material.set", 1, "visitor", "document"],
      ["object.transform", 1, "visitor", "document"],
      ["object.move", 1, "visitor", "document"],
    ]);
  });

  it("refuses repeated and malformed ids", () => {
    const [command] = editorCommands.commands;
    for (const id of [
      "",
      "rename",
      "object.",
      ".rename",
      "Object.rename",
      "object rename",
      "object.rename!",
      "x object.rename",
    ])
      expect(() => createRegistry([{ ...command, id }]), id).toThrow(
        /nombrado/,
      );
    expect(() => createRegistry([command, { ...command }])).toThrow(
      /object\.rename/,
    );
    const three = { ...command, id: "render.photo.start" };
    expect(createRegistry([command, three]).commands).toEqual([command, three]);
  });

  it("gives a unit to real quantities of each input", () => {
    interface Schema {
      type?: string;
      enum?: string[];
      properties?: Record<string, Schema>;
      prefixItems?: Schema[];
    }
    for (const { id, input, units } of editorCommands.commands) {
      const { properties = {} } = z.toJSONSchema(input) as Schema;
      for (const [name, unit] of Object.entries(units)) {
        const { type, prefixItems } = properties[name] ?? {};
        const types = prefixItems?.map((item) => item.type) ?? [type];
        expect(new Set(types), `${id} ${name}`).toEqual(
          new Set([unit === "document" ? "object" : "number"]),
        );
        if (unit === "unit" || unit === "space")
          expect(properties[unit]?.enum, `${id} ${unit}`).toBeTruthy();
      }
      // The two reserved names always belong to a quantity.
      for (const name of ["unit", "space"])
        if (properties[name] && !Object.values(units).includes("unit"))
          expect(Object.values(units), `${id} ${name}`).toContain(name);
    }
  });
});

describe("prepare", () => {
  it("returns the edited document and leaves everything else alone", () => {
    const { doc, scene, host } = fixture(),
      before = JSON.stringify(doc),
      live = scene.get("sofa")!.matrix.toArray();
    const calls = [rename("sofa", " Nuevo "), move("sofa", -1), turn("part")];
    const plan = editorCommands.prepare(doc, calls, host());
    expect(plan.base).toBe(doc);
    expect(plan.changed).toEqual(["sofa", "part"]);
    expect(node(plan.document, "sofa").name).toBe("Nuevo");
    expect(x(plan.document, "sofa")).toBeCloseTo(-1);
    // The viewer compares by identity to know what it has to redo.
    expect(node(plan.document, "table")).toBe(node(doc, "table"));
    expect(plan.document.resources).toBe(doc.resources);
    expect(JSON.stringify(doc)).toBe(before);
    expect(scene.get("sofa")!.matrix.toArray()).toEqual(live);
    expect(editorCommands.prepare(doc, calls, host())).toEqual(plan);
  });

  it("reads the units, the axes and the finish that each call asks for", () => {
    const { doc, host } = fixture();
    const after = (...calls: ReturnType<typeof call>[]) =>
      editorCommands.prepare(doc, calls, host()).document;
    for (const [unit, metres] of [
      ["m", 1],
      ["cm", 0.01],
      ["mm", 0.001],
      ["in", 0.0254],
      ["ft", 0.3048],
    ] as const)
      expect(x(after(move("sofa", -1, { unit })), "sofa")).toBeCloseTo(-metres);
    // The set stands at 10 m, and its part 2 m further.
    const position = [13, 0.5, 0];
    expect(
      x(after(turn("part", { position, space: "world" })), "part"),
    ).toBeCloseTo(3);
    expect(x(after(turn("part", { position })), "part")).toBeCloseTo(13);
    const painted = dress("sofa", { color: "#336699" }),
      rough = dress("sofa", { roughness: 0.5 });
    expect(node(after(painted, rough), "sofa").materials[0]).toEqual({
      color: "#336699",
      roughness: 0.5,
    });
    Object.assign(rough.input, { replace: true });
    expect(node(after(painted, rough), "sofa").materials[0]).toEqual({
      roughness: 0.5,
    });
  });

  it("checks once the final place of all that moves", () => {
    const { doc, host } = fixture();
    const checked: Record<string, number[]>[] = [];
    const ctx = {
      ...host(),
      checkPlacement: (matrices: Record<string, number[]>) => {
        checked.push(matrices);
      },
    };
    editorCommands.prepare(doc, [rename("sofa"), dress("sofa", {})], ctx);
    expect(checked).toEqual([]);
    const { document } = editorCommands.prepare(
      doc,
      [move("sofa", 1), rename("table"), turn("set"), move("sofa", 1)],
      ctx,
    );
    const { matrix } = node(document, "sofa");
    expect(matrix[12]).toBeCloseTo(2);
    expect(checked).toEqual([
      { sofa: matrix, set: node(document, "set").matrix },
    ]);
    // With the rule of the live scene, a place that is taken is refused.
    expect(
      refusal(() => editorCommands.prepare(doc, [move("sofa", 3)], host())),
    ).toMatchObject({
      code: "validation",
      message: text(/«table»/),
      at: undefined,
    });
  });

  it("reads each call against what the previous ones left", () => {
    const { doc, host } = fixture();
    const lock = (id: string, locked: boolean) =>
      editing(`test.${locked ? "lock" : "unlock"}`, (draft) => {
        node(draft, id).locked = locked;
        return [id];
      });
    const { prepare } = createRegistry([
      ...editorCommands.commands,
      lock("set", true),
      lock("fixed", false),
    ]);
    const { document } = prepare(
      doc,
      [call("test.unlock", {}), move("fixed", 1)],
      host(),
    );
    expect(x(document, "fixed")).toBeCloseTo(7);
    // The lock of a set also holds its parts.
    expect(
      refusal(() =>
        prepare(doc, [call("test.lock", {}), move("part", 1)], host()),
      ),
    ).toMatchObject({ code: "availability", at: 1 });
  });

  it("forgets the place of a piece that the batch removes", () => {
    const { doc, host } = fixture(),
      ctx = { ...host(), checkPlacement: (m: object) => places.push(m) },
      places: object[] = [];
    const remove = editing("test.remove", (draft) => {
      draft.nodes = draft.nodes.filter((n) => n.id !== "sofa");
      return ["sofa"];
    });
    const { document } = createRegistry([
      ...editorCommands.commands,
      remove,
    ]).prepare(
      doc,
      [move("sofa", 1), call("test.remove", {}), move("table", 1)],
      ctx,
    );
    expect(node(document, "sofa")).toBeUndefined();
    expect(places).toEqual([{ table: node(document, "table").matrix }]);
  });

  it("explains a refusal of the domain and does not hide a bug", () => {
    const { doc, host } = fixture();
    const failing = (error: Error) => () =>
      createRegistry([
        editing("test.fail", () => {
          throw error;
        }),
      ]).prepare(doc, [call("test.fail", {})], host());
    const cause = Error("No cabe");
    expect(refusal(failing(cause))).toEqual({
      code: "validation",
      message: "No cabe",
      details: [],
      at: 0,
    });
    expect(failing(cause)).toThrow(expect.objectContaining({ cause }));
    const bug = new TypeError("x is undefined");
    expect(failing(bug)).toThrow(bug);
  });
});

describe("commit", () => {
  it("is one undo step over the document the plan started from", () => {
    const { doc, host } = fixture();
    const editor = () => useEditor.getState();
    editor().open(doc);
    const base = editor().document!;
    const plan = editorCommands.prepare(
      base,
      [rename("sofa"), move("sofa", -1), move("table", 1)],
      host(),
    );
    expect(editor().document).toBe(base);
    const step = editorCommands.commit(plan, editor().document!);
    expect(step).toEqual({
      document: plan.document,
      changed: ["sofa", "table"],
    });
    editor().commit((d) => {
      Object.assign(d, step.document);
    });
    const after = editor().document!;
    expect(node(after, "sofa").name).toBe("Nuevo");
    expect(x(after, "table")).toBeCloseTo(4);
    expect(editor().past).toEqual([base]);
    // The same plan cannot be applied twice, nor over another edit.
    expect(refusal(() => editorCommands.commit(plan, after))).toMatchObject({
      code: "conflict",
      message: "La escena ha cambiado",
      details: [base.modified, after.modified],
    });
    expect(editor().document).toBe(after);
    expect(editor().past).toHaveLength(1);
    editor().undo();
    expect(editor().document).toBe(base);
    expect(editorCommands.commit(plan, base)).toEqual(step);
  });

  it("compares the document itself, not only its date", () => {
    const { doc, host } = fixture();
    const plan = editorCommands.prepare(doc, [move("sofa", -1)], host());
    expect(
      refusal(() => editorCommands.commit(plan, { ...doc })),
    ).toMatchObject({ code: "conflict" });
  });
});

describe("refusals", () => {
  const { doc, host } = fixture();
  const prepare = (
    calls: Parameters<typeof editorCommands.prepare>[1],
    caller: Partial<Caller> = {},
  ) => surface().prepare(doc, calls, host(caller));
  const run = (one: ReturnType<typeof call>, caller: Partial<Caller> = {}) =>
    surface().run(doc, one, { scope: "author", ...caller });
  const mode = call("view.mode.set", { mode: "plan" });
  const photo = call("render.photo.start", { samples: 1 });
  const supply = { sku: "", manufacturer: "", quantity: 1 };
  const signal = AbortSignal.abort();
  const generic = "Acción no disponible en este contexto";
  /** The compiler asks for the cases of every code. */
  const cases: Record<Code, [() => unknown, string[], (string | RegExp)?][]> = {
    uuid: [
      [() => prepare([rename("ghost")]), ["ghost"], "No existe el nodo ghost"],
      [() => prepare([move("ghost", 1)]), ["ghost"]],
      [() => prepare([dress("ghost", {})]), ["ghost"]],
    ],
    revision: [
      [
        () => prepare([rename("sofa")], { revision: "old" }),
        ["old", doc.modified],
        "Revisión desactualizada",
      ],
      [() => run(mode, { revision: "" }), ["", doc.modified]],
    ],
    units: [
      [
        () => prepare([move("sofa", 1, { unit: "km" })]),
        ["unit"],
        /^unit .*"cm"/,
      ],
      [() => prepare([move("sofa", 1, { unit: undefined })]), ["unit"]],
      [() => prepare([move("sofa", 1, { space: "local" })]), ["space"]],
      [() => prepare([turn("sofa", { space: "local" })]), ["space"]],
      // Among several fields, the unit is what has to be put right first.
      [
        () => prepare([move("sofa", 5000, { unit: "km" })]),
        ["delta.0", "unit"],
      ],
      [
        () =>
          prepare([
            dress("sofa", { supply: { ...supply, unitPrice: 1, unit: "kg" } }),
          ]),
        ["value.supply.unit"],
      ],
    ],
    scope: [
      [
        () => prepare([rename("sofa")], { scope: "visitor" }),
        ["object.rename"],
        generic,
      ],
      [() => run(photo, { scope: "visitor" }), ["render.photo.start"]],
    ],
    effect: [
      [() => prepare([mode]), ["view.mode.set", "session"], generic],
      [() => prepare([photo]), ["render.photo.start", "job"]],
      [() => run(rename("sofa")), ["object.rename", "document"], generic],
    ],
    availability: [
      [() => prepare([call("object.eval", {})]), ["object.eval"], generic],
      [() => run(call("object.eval", {})), ["object.eval"]],
      [() => prepare([move("fixed", 1)]), ["object.move"], /bloqueado/],
      [() => prepare([turn("fixed")]), ["object.transform"], /bloqueado/],
      [() => prepare([move("room", 1)]), ["object.move"], /arquitectura/],
    ],
    validation: [
      [
        () =>
          prepare([
            move("sofa", 1, { delta: [1001, 0, "x"], script: "alert()" }),
          ]),
        ["delta.0", "delta.2", ""],
        /^delta\.0 .* · delta\.2 .* · Unrecognized key: "script"$/,
      ],
      [() => prepare([turn("sofa", { space: "world", scale: 2 })]), ["scale"]],
      [
        () => prepare([{ ...rename("sofa"), version: 2 }]),
        ["version"],
        generic,
      ],
      [() => prepare([dress("sofa", {}, 9)]), [], /material/],
      [
        () => prepare([dress("sofa", { maps: { color: "b".repeat(64) } })]),
        [],
        /textura/,
      ],
      // The name of a price is not the name of a unit.
      [
        () =>
          prepare([
            dress("sofa", { supply: { ...supply, unitPrice: -1, unit: "ud" } }),
          ]),
        ["value.supply.unitPrice"],
      ],
    ],
    conflict: [
      [
        () => prepare([move("sofa", -1), move("set", 1), move("part", 1)]),
        ["set", "part"],
        /separadas/,
      ],
      [() => prepare([turn("part"), move("set", 1)]), ["part", "set"]],
    ],
    cancelled: [
      [
        () => prepare([move("sofa", -1)], { signal }),
        [],
        "Operación cancelada",
      ],
      [() => run(mode, { signal }), []],
    ],
  };
  it.each(Object.entries(cases))("%s", (code, list) => {
    const before = JSON.stringify(doc);
    for (const [action, details, message = /./] of list) {
      const error = refusal(action);
      expect(error).toMatchObject({ code, details, message: text(message) });
    }
    expect(JSON.stringify(doc)).toBe(before);
  });

  it("have a message in every language", () => {
    for (const locale of ["en", "fr", "de", "it", "pt", "zh", "hi"]) {
      const texts = JSON.parse(
        readFileSync(`packages/i18n/${locale}.json`, "utf8"),
      );
      for (const code of Object.keys(cases) as Code[]) {
        const { message } = new CommandError(code, ["{0}"]);
        expect(texts[message], `${locale} ${message}`).toBeTruthy();
      }
    }
  });

  it("accept the calls once they are right", () => {
    const accepted = (
      calls: Parameters<typeof prepare>[0],
      caller?: Partial<Caller>,
    ) => expect(refusal(() => prepare(calls, caller))).toBe("accepted");
    accepted([move("sofa", -1)], { revision: doc.modified, scope: "visitor" });
    accepted([turn("sofa")], { signal: new AbortController().signal });
    accepted([{ ...move("sofa", -1), version: 1 }], { scope: "visitor" });
    accepted([dress("fixed", { color: "#336699" })], { scope: "visitor" });
    accepted([rename("fixed"), rename("room")]);
    accepted([turn("sofa", { space: "world", yaw: 45 })]);
    // The same piece can move again, and so can the parts of one set.
    accepted([move("part", 1), move("part", 1), move("other", 1)]);
    expect(refusal(() => run(mode))).toBe("accepted");
    expect(refusal(() => run(photo))).toBe("accepted");
  });

  it("say at which call the batch stopped", () => {
    const incomplete = call("object.rename", { id: "sofa" });
    expect(refusal(() => prepare([rename("sofa"), incomplete]))).toMatchObject({
      code: "validation",
      details: ["name"],
      at: 1,
    });
    expect(
      refusal(() =>
        prepare([rename("sofa"), rename("table"), move("room", 1)]),
      ),
    ).toMatchObject({ code: "availability", at: 2 });
    expect(refusal(() => run(rename("sofa")))).toMatchObject({ at: undefined });
  });

  it("stay short when a document is broken in many places", () => {
    const wreck = editing("test.wreck", (draft) => {
      draft.nodes = Array.from({ length: 500 }, () => ({}) as SceneNode);
      return [];
    });
    const error = refusal(() =>
      createRegistry([wreck]).prepare(doc, [call("test.wreck", {})], host()),
    );
    if (typeof error === "string") throw Error(error);
    expect(error).toMatchObject({ code: "validation", at: undefined });
    expect(error.details).toHaveLength(8);
    expect(error.message.length).toBeLessThan(1000);
  });
});

describe("session and job commands", () => {
  it("run outside the document and its history", () => {
    const { doc, host } = fixture(),
      { state, prepare, run } = surface(),
      plan = { ...call("view.mode.set", { mode: "plan" }), version: 2 };
    // One foreign call stops the batch, and nothing has run.
    expect(
      refusal(() => prepare(doc, [rename("sofa"), plan], host())),
    ).toMatchObject({ code: "effect", at: 1 });
    expect(state.mode).toBe("scene");
    expect(run(doc, plan, { scope: "visitor" })).toBeUndefined();
    expect(state.mode).toBe("plan");
    expect(
      refusal(() => run({ ...doc, nodes: [] }, plan, { scope: "visitor" })),
    ).toMatchObject({
      code: "availability",
      message: "Nada para visitor",
      details: ["view.mode.set"],
    });
  });

  it("a job answers with its record and reports under the same id", () => {
    const { doc } = fixture(),
      { state, run } = surface(),
      reported: Job[] = [];
    const start = call("render.photo.start", { samples: 4 });
    const job = run(doc, start, {
      scope: "author",
      onJob: (next) => reported.push(next),
    });
    const { id, command, revision } = job!;
    expect(job).toMatchObject({ id: "job-1", status: "running", progress: 0 });
    expect(reported).toEqual([
      { id, command, revision, status: "done", result: 4 },
    ]);
    // A refused launch does not start anything.
    refusal(() =>
      run(doc, call("render.photo.start", { samples: 0 }), { scope: "author" }),
    );
    expect(state.started).toBe(1);
  });
});

describe("applyEditorTransaction", () => {
  const transaction = (...operations: object[]) => ({ version: 1, operations });
  const named = { type: "rename", id: "sofa", name: "Nuevo" };

  it("goes through the registry under its short names", () => {
    const { doc, scene, host } = fixture(),
      { id, ...pose } = { id: "set", position: [12, 0, 0], yaw: 90 },
      finish = { id: "table", slot: 0, value: { color: "#336699" } },
      step = { id: "sofa", delta: [-50, 0, 0], unit: "cm", space: "world" };
    const result = applyEditorTransaction(
      doc,
      transaction(
        named,
        { type: "move", ...step },
        { type: "material", ...finish },
        { type: "transform", id, ...pose },
      ),
      scene,
    );
    const { document, changed } = editorCommands.prepare(
      doc,
      [
        rename("sofa"),
        call("object.move", step),
        call("material.set", finish),
        turn(id, pose),
      ],
      host(),
    );
    expect(result).toEqual({ document, changed });
    expect(changed).toEqual(["sofa", "table", "set"]);
    expect(x(document, "sofa")).toBeCloseTo(-0.5);
    expect(node(document, "table").materials[0]).toEqual(finish.value);
  });

  it("acts for the author unless it is told who calls", () => {
    const { doc, scene } = fixture();
    const edit = (operation: object, caller?: Caller) =>
      refusal(() =>
        applyEditorTransaction(doc, transaction(operation), scene, caller),
      );
    const turned = { type: "transform", id: "sofa", yaw: 90 };
    expect(edit(named)).toBe("accepted");
    expect(edit(named, { scope: "visitor" })).toMatchObject({ code: "scope" });
    expect(edit(turned, { scope: "visitor" })).toBe("accepted");
    const read = (revision: string) => ({ scope: "author", revision }) as const;
    expect(edit(named, read(doc.modified))).toBe("accepted");
    expect(edit(named, read("old"))).toMatchObject({ code: "revision" });
    const signal = AbortSignal.abort();
    expect(edit(named, { scope: "author", signal })).toMatchObject({
      code: "cancelled",
    });
  });

  it("refuses with codes what is wrong in a transaction", () => {
    const { doc, scene } = fixture();
    const apply = (input: unknown) =>
      refusal(() => applyEditorTransaction(doc, input, scene));
    const move = { type: "move", id: "sofa", delta: [3, 0, 0], unit: "m" };
    for (const [input, path, code = "validation"] of [
      [null, ""],
      [{ ...transaction(named), version: 2 }, "version"],
      [transaction(), "operations"],
      [transaction(...Array(101).fill(named)), "operations"],
      [transaction(named, { ...named, type: "delete" }), "operations.1.type"],
      [transaction({ ...named, script: "x" }), "operations.0"],
      [transaction(move), "operations.0.space", "units"],
    ] as const)
      expect(apply(input), path).toMatchObject({ code, details: [path] });
    // The new place is over the table: the message of the domain gets out.
    expect(apply(transaction({ ...move, space: "world" }))).toMatchObject({
      code: "validation",
      message: text(/«table»/),
    });
  });

  it("only speaks to the version of the commands it was written for", () => {
    const { doc, scene } = fixture(),
      [command] = editorCommands.commands;
    const apply = () => applyEditorTransaction(doc, transaction(named), scene);
    command.version = 2;
    try {
      expect(refusal(apply)).toMatchObject({ details: ["version"], at: 0 });
    } finally {
      command.version = 1;
    }
    expect(refusal(apply)).toBe("accepted");
  });

  it("still validates the document that comes out", () => {
    const { doc, scene } = fixture(),
      flat = structuredClone(doc) as Project;
    node(flat, "set").matrix = new Matrix4().makeScale(1, 0, 1).toArray();
    expect(
      refusal(() => applyEditorTransaction(flat, transaction(named), scene)),
    ).toMatchObject({
      code: "validation",
      details: ["nodes.3.matrix"],
      message: text(/^nodes\.3\.matrix .*singular/),
    });
  });
});

describe("docs/COMMAND_CONTRACT_ES.md", () => {
  const contract = readFileSync("docs/COMMAND_CONTRACT_ES.md", "utf8");
  const section = (name: string) => {
    const text = contract.split(`<!-- ${name} -->`)[1];
    if (!text) throw Error(`Missing ${name} in the contract`);
    return text.trim();
  };
  const names = (cell: string) =>
    [...cell.matchAll(/`([^`]+)`/g)].map(([, name]) => name);
  /** Names in each cell of the table after a mark, without its header. */
  const table = (name: string) =>
    section(name)
      .split(/\n\s*\n/)[0]
      .split("\n")
      .slice(2)
      .map((row) => row.split("|").slice(1, -1).map(names));
  const rows = table("operations").flatMap(
    ([ids, [effect], [scope], ...uses]) =>
      ids.map((id) => ({ id, effect, scope, uses })),
  );
  /** Names that a discriminated union of operations accepts. */
  const operations = (schema: z.ZodType, key: string) => {
    const { oneOf } = z.toJSONSchema(schema, { io: "input" }) as {
      oneOf: { properties: Record<string, { const: string }> }[];
    };
    return oneOf.map(({ properties }) => properties[key].const).sort();
  };

  it("gives a command to every operation of today", () => {
    const used = (column: number) =>
      [...new Set(rows.flatMap(({ uses }) => uses[column]))].sort();
    expect(used(0)).toEqual(
      operations(transactionSchema.shape.operations.element, "type"),
    );
    expect(used(1)).toEqual(
      operations(editSceneSchema.shape.operations.element, "type"),
    );
    expect(used(2)).toEqual(operations(liveEditActionSchema, "kind"));
  });

  it("sorts every callback of SceneCanvas", () => {
    const source = readFileSync(
      "apps/desktop/src/workspace/ui/SceneCanvas.tsx",
      "utf8",
    );
    const callbacks = [...source.matchAll(/\b(on[A-Z]\w*)[=:]/g)]
      .map(([, name]) => name)
      .filter((name) => name !== "onClick");
    expect(callbacks.length).toBeGreaterThan(20);
    const [chapter] = section("operations").split("\n## ");
    const sorted = names(chapter).map((name) => name.split(".").at(-1));
    for (const name of callbacks) expect(sorted).toContain(name);
  });

  it("names every command once, with an effect and a scope", () => {
    const [command] = editorCommands.commands;
    expect(() =>
      createRegistry(rows.map(({ id }) => ({ ...command, id }))),
    ).not.toThrow();
    const effects: Record<Command["effect"], true> = {
        document: true,
        session: true,
        job: true,
      },
      scopes: Record<Caller["scope"], true> = { author: true, visitor: true };
    for (const { id, effect, scope } of rows) {
      expect(effects, id).toHaveProperty(effect);
      expect(scopes, id).toHaveProperty(scope);
    }
  });

  it("agrees with the commands already registered", () => {
    for (const { id, effect, scope } of editorCommands.commands)
      expect(rows.find((row) => row.id === id)).toMatchObject({
        effect,
        scope,
      });
  });

  it("covers the commands planned for 1.6 and later with their effect", () => {
    const planned: Record<Command["effect"], string[]> = {
      session: [
        "render.engine.set",
        "view.realistic.toggle",
        "xr.settings.set",
        "tour.play",
      ],
      document: ["object.insert", "environment.patch"],
      job: [
        "catalog.pack.install",
        ...["photo", "image", "video", "lightmap"].flatMap((kind) => [
          `render.${kind}.start`,
          `render.${kind}.cancel`,
        ]),
      ],
    };
    for (const [effect, ids] of Object.entries(planned))
      for (const id of ids)
        expect(rows.find((row) => row.id === id)?.effect, id).toBe(effect);
  });

  it("lists the codes and the job states of the types", () => {
    const codes: Record<Code, true> = {
      uuid: true,
      revision: true,
      units: true,
      scope: true,
      effect: true,
      availability: true,
      validation: true,
      conflict: true,
      cancelled: true,
    };
    const states: Record<Job["status"], true> = {
      queued: true,
      running: true,
      done: true,
      failed: true,
      cancelled: true,
    };
    const first = (name: string) => table(name).flatMap(([cell]) => cell);
    expect(first("errors")).toEqual(Object.keys(codes));
    expect(first("job-states")).toEqual(Object.keys(states));
  });

  it("publishes environment patches that lose nothing", () => {
    const [, block] = section("environment-patch").match(
      /^```json\s([\s\S]*?)```/,
    )!;
    type Lighting = z.infer<typeof lightingSchema>;
    const { base, cases } = JSON.parse(block) as {
      base: Lighting;
      cases: {
        input: {
          preset?: keyof typeof environments;
          exposure?: number;
          settings?: Record<string, unknown>;
        };
        changes: Record<string, unknown> & { environment?: object };
      }[];
    };
    const strict = (value: unknown) =>
      z
        .strictObject({
          ...lightingSchema.shape,
          environment: lightingSchema.shape.environment.unwrap().strict(),
        })
        .parse(value);
    expect(strict(base)).toEqual(base);
    expect(base.environment).toMatchObject({
      hdrAsset: hash,
      sky: true,
      exteriorContext: "garden",
    });
    const withoutNulls = (value: object) =>
      JSON.parse(JSON.stringify(value, (_, v) => v ?? undefined));
    /** The rules of the contract, one by one. */
    const patch = ({
      preset,
      exposure,
      settings,
    }: (typeof cases)[0]["input"]) => {
      const light = {
        ...(preset && { ...environments[preset], hour: null }),
        ...settings,
      };
      const sun = ["hour", "sunAzimuth", "sunElevation", "sunIntensity"].some(
        (key) => key in light,
      );
      return withoutNulls({
        ...base,
        ...(sun && { solarStudy: null }),
        exposure: exposure ?? base.exposure,
        environment: {
          ...base.environment,
          ...(sun && { studyGround: null }),
          ...light,
        },
      });
    };
    expect(cases.length).toBeGreaterThan(2);
    for (const { input, changes } of cases) {
      const environment = { ...base.environment, ...changes.environment };
      const expected = withoutNulls({ ...base, ...changes, environment });
      expect(patch(input)).toEqual(expected);
      expect(strict(expected)).toEqual(expected);
    }
  });
});
