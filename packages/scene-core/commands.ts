import type { Object3D } from "three";
import { z } from "zod";
import { validateProject, type Project } from "../document";
import { cloneData } from "../document/clone";
import { shareUnchanged } from "../document/share";
import { t as uiText } from "../i18n";

const unavailable = "Acción no disponible en este contexto";
/** Every code, with its message when the refusal does not bring one. */
const messages = {
  uuid: "No existe el nodo {0}",
  revision: "Revisión desactualizada",
  units: "Medida inválida",
  scope: unavailable,
  effect: unavailable,
  availability: unavailable,
  validation: unavailable,
  conflict: "La escena ha cambiado",
  cancelled: "Operación cancelada",
};
/** Nothing has been edited when it is thrown. `details` are ids, input fields or
 * revisions; `at`, the call of the batch where it stopped. */
export class CommandError extends Error {
  name = "CommandError";
  at?: number;
  constructor(
    readonly code: keyof typeof messages,
    readonly details: readonly string[] = [],
    message = uiText(messages[code], details),
    cause?: unknown,
  ) {
    super(message, { cause });
  }
}
/** Schemas refuse with a ZodError and domain functions with a plain Error. Any
 * other, such as a TypeError, is a bug and goes through as it is. */
export function refusing<T>(action: () => T, at?: number): T {
  try {
    return action();
  } catch (error) {
    let refusal = error;
    if (error instanceof z.ZodError) {
      const issues = error.issues.slice(0, 8); // There can be thousands.
      const fields = issues.map((i) => i.path.join("."));
      refusal = new CommandError(
        fields.some((f) => /\b(unit|space)$/.test(f)) ? "units" : "validation",
        fields,
        issues.map((i, n) => `${fields[n]} ${i.message}`.trim()).join(" · "),
        error,
      );
    } else if (error instanceof Error && error.name === "Error")
      refusal = new CommandError("validation", [], error.message, error);
    if (refusal instanceof CommandError) refusal.at ??= at;
    throw refusal;
  }
}
export function targetNode(doc: Project, id: string) {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node) throw new CommandError("uuid", [id]);
  return node;
}

/** One launch of a job command. Each record replaces the last one with its id,
 * and none follows done, failed or cancelled. `revision` is the one it reads. */
export type Job = { id: string; command: string; revision: string } & (
  | { status: "queued" | "running"; progress: number }
  | { status: "done"; result: unknown }
  | { status: "failed" | "cancelled"; error: CommandError }
);
export interface Caller {
  /** A visitor edits a private copy of the published scene. */
  scope: "author" | "visitor";
  /** `modified` of the document that it read. */
  revision?: string;
  signal?: AbortSignal;
  /** Receives every later record of a job. */
  onJob?(job: Job): void;
}
interface Host extends Caller {
  /** Live objects by node id. */
  scene: Map<string, Object3D>;
  /** Gets the final local matrix of all that a batch moves; throws to refuse. */
  checkPlacement(matrices: Record<string, number[]>): void;
}
/** A command adds to `moved` the ids that change place. */
type Batch = { scene: Host["scene"]; moved: Set<string> };
export type Command<S extends z.ZodType = z.ZodType> = {
  /** Noun and verb, as in object.rename. Saved calls name it: do not reuse. */
  id: string;
  /** Goes up when the input changes shape or meaning. */
  version: number;
  scope: Caller["scope"];
  input: S;
  /** By field: a unit, the `unit` or `space` field that chooses it, or
   * "document" for a fragment with the units of the project format. */
  units: Record<string, "m" | "deg" | "unit" | "space" | "document">;
  /** For ribbon, palette and help. Texts are Spanish keys of packages/i18n. */
  presentation?: Record<"labelKey" | "group" | "icon", string> & {
    shortcut?: string;
  };
  /** Translated reason why it cannot run now, so surfaces can disable it. */
  unavailable?(doc: Project, input: z.output<S>, ctx: Caller): string | void;
} & (
  | {
      effect: "document";
      /** Changes the draft and returns the ids it touches, a new one first. */
      edit(draft: Project, input: z.output<S>, batch: Batch): string[];
    }
  | { effect: "session"; run(input: z.output<S>, ctx: Caller): void }
  | { effect: "job"; run(input: z.output<S>, ctx: Caller): Job }
);
export const defineCommand = <S extends z.ZodType>(command: Command<S>) =>
  command;
type Call = { command: string; version?: number; input: unknown };

/** Each surface builds one with the commands it offers. */
export function createRegistry(commands: readonly Command[]) {
  const byId = new Map<string, Command>();
  for (const command of commands) {
    if (!/^[a-z]+(\.[a-z]+)+$/.test(command.id) || byId.has(command.id))
      throw Error(`Comando repetido o mal nombrado: "${command.id}"`);
    byId.set(command.id, command);
  }
  function admit(doc: Project, call: Call, ctx: Caller) {
    if (ctx.signal?.aborted) throw new CommandError("cancelled");
    if (ctx.revision !== undefined && ctx.revision !== doc.modified)
      throw new CommandError("revision", [ctx.revision, doc.modified]);
    const command = byId.get(call.command);
    if (!command) throw new CommandError("availability", [call.command]);
    if (command.scope === "author" && ctx.scope !== "author")
      throw new CommandError("scope", [command.id]);
    if ((call.version ?? command.version) !== command.version)
      throw new CommandError("validation", ["version"]);
    const input = command.input.parse(call.input);
    const reason = command.unavailable?.(doc, input, ctx);
    if (reason) throw new CommandError("availability", [command.id], reason);
    return { command, input };
  }
  /** Edits a copy, all or nothing: `doc`, the scene and the history stay. What
   * the batch does not touch keeps its identity, which the viewer compares. */
  function prepare(doc: Project, calls: readonly Call[], ctx: Host) {
    const draft = cloneData(doc),
      changed = new Set<string>(),
      moved = new Set<string>();
    calls.forEach((call, at) =>
      refusing(() => {
        const { command, input } = admit(draft, call, ctx);
        if (command.effect !== "document")
          throw new CommandError("effect", [command.id, command.effect]);
        const ids = command.edit(draft, input, { scene: ctx.scene, moved });
        ids.forEach((id) => changed.add(id));
      }, at),
    );
    return refusing(() => {
      const matrices: Record<string, number[]> = {};
      for (const { id, matrix } of draft.nodes)
        if (moved.has(id)) matrices[id] = matrix;
      if (moved.size) ctx.checkPlacement(matrices);
      const document = shareUnchanged(doc, validateProject(draft));
      return { base: doc, document, changed: [...changed] };
    });
  }
  return {
    commands,
    prepare,
    /** The plan as one undo step, only over the document it started from. */
    commit(plan: ReturnType<typeof prepare>, current: Project) {
      const { base, document, changed } = plan;
      if (current === base) return { document, changed };
      throw new CommandError("conflict", [base.modified, current.modified]);
    },
    /** For session and job commands, which never enter the undo history. */
    run(doc: Project, call: Call, ctx: Caller) {
      const { command, input } = refusing(() => admit(doc, call, ctx));
      if (command.effect === "document")
        throw new CommandError("effect", [command.id, command.effect]);
      return command.run(input, ctx);
    },
  };
}
