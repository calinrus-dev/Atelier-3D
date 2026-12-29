import { z } from "zod";
import { t as uiText } from "../i18n";

/** Limits of a stored project. docs/DOCUMENT_FORMAT_V3_ES.md publishes this
 * table as JSON, so the TypeScript and Rust tests read one source. */
export const LIMITS = {
  fileIdLength: 179,
  localIdLength: 180,
  affineTolerance: 1e-10,
  affineRepair: 1e-7,
  minDeterminant: 1e-12,
  nodes: 10000,
  ancestors: 100,
  options: 1000,
  minVariants: 2,
  maxVariants: 30,
  scenarios: 12,
  levels: 32,
  zones: 100,
  documentBytes: 20 * 1024 * 1024,
  assetBytes: 200 * 1024 * 1024,
} as const;
/** Entries of `requires` that this build can open. */
export const FEATURES: readonly string[] = ["scenario-deltas"];

const reserved = ["__proto__", "constructor", "prototype"];
const idSchema = (chars: string, length: number) =>
  z
    .string()
    .regex(RegExp(`^(?!(${reserved.join("|")})$)${chars}{1,${length}}$`));
/** Projects, nodes, options and scenarios: what the desktop store accepts.
 * Projects name files, and `:` separates the parts of derived ids. */
export const fileIdSchema = idSchema("[\\w-]", LIMITS.fileIdLength);
/** Levels, views, variants and other ids that only the document uses. */
export const localIdSchema = idSchema("[\\w:/.-]", LIMITS.localIdLength);
export const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);

const { abs, max } = Math;
const affineError = (m: readonly number[]) =>
  max(abs(m[3]), abs(m[7]), abs(m[11]), abs(m[15] - 1));
/** The store refuses rows beyond affineTolerance. A GLB written in float32 can
 * exceed it, so its row is rewritten. Saved matrices keep their exact bits:
 * bakes and proposals are identified by a hash of this content. */
export const matrixSchema = z
  .array(z.number().finite())
  .length(16)
  .refine(
    (m) => affineError(m) < LIMITS.affineRepair,
    "La transformación debe ser afín",
  )
  .refine(
    (m) =>
      abs(
        m[0] * (m[5] * m[10] - m[6] * m[9]) -
          m[4] * (m[1] * m[10] - m[2] * m[9]) +
          m[8] * (m[1] * m[6] - m[2] * m[5]),
      ) >= LIMITS.minDeterminant,
    "Transformación singular",
  )
  .overwrite((m) =>
    affineError(m) > LIMITS.affineTolerance
      ? m.map((v, i) => (i % 4 === 3 ? Number(i === 15) : v))
      : m,
  );

/** App version that saved the document. Informative: `requires` decides. */
export const writerVersionSchema = z
  .string()
  .max(64)
  .regex(
    /^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}(-[\da-zA-Z.-]+)?(\+[\da-zA-Z.-]+)?$/,
  );
export const requiresSchema = z
  .array(z.string().regex(/^(?=.{1,64}$)[a-z][a-z\d]*(-[a-z\d]+)*$/))
  .max(64)
  .refine((names) => new Set(names).size === names.length);
/** These fields keep their name and type in every later version. */
const envelopeSchema = z
  .object({
    format: z.literal("atelier-project"),
    version: z.number().int().min(1),
    writerVersion: writerVersionSchema.optional(),
    requires: requiresSchema.optional(),
  })
  .refine((e) => e.version < 3 || e.writerVersion, { path: ["writerVersion"] })
  .refine((e) => e.version < 3 || e.requires, { path: ["requires"] });

/** Opening stops: going on would lose data or misread the document. */
export class DocumentFormatError extends Error {
  constructor(
    readonly code: "invalid" | "version" | "requires" | "unknown-fields",
    readonly details: readonly string[],
  ) {
    const cause = details.slice(0, 8).join(", ");
    super(`${uiText("Proyecto o versión no compatible")} · ${cause}`);
  }
}
/** Version of a document, once its envelope says that this build can read it. */
export function readableVersion(input: unknown): number {
  const { data, error } = envelopeSchema.safeParse(input);
  if (error)
    throw new DocumentFormatError("invalid", [
      error.issues[0].path.join(".") || "format",
    ]);
  const { version, requires = [] } = data;
  if (version > 3) throw new DocumentFormatError("version", [`${version}`]);
  const unknown = requires.filter((name) => !FEATURES.includes(name));
  if (unknown.length) throw new DocumentFormatError("requires", unknown);
  return version;
}
/** Fields of a stored value that parsing left out: what saving would delete.
 * Array positions read as `*`. Reserved keys are refused even if they survive. */
export function lostFields(stored: object, parsed: object): string[] {
  const lost = new Set<string>();
  const compare = (from: object, to: object, path: string) => {
    for (const [key, value] of Object.entries(from)) {
      const at = path + (Array.isArray(from) ? "*" : key);
      if (reserved.includes(key))
        throw new DocumentFormatError("invalid", [at]);
      if (value !== undefined && !Object.hasOwn(to, key)) lost.add(at);
      else if (value !== null && typeof value === "object")
        compare(value, Reflect.get(to, key), `${at}.`);
    }
  };
  compare(stored, parsed, "");
  return [...lost];
}
/** The base without `removed`, plus each record of `placed` at its final
 * position; a record replaces the base node of its id. Undefined if invalid. */
export function placeNodes<T extends { id: string }>(
  base: readonly T[],
  removed: readonly string[],
  placed: readonly { at: number; node: T }[],
): T[] | undefined {
  const kept = new Set(base.map((node) => node.id));
  if (!removed.every((id) => kept.delete(id))) return;
  for (const { node } of placed) kept.delete(node.id);
  const rest = base.filter((node) => kept.has(node.id));
  const nodes: T[] = [];
  let taken = 0;
  for (const { at, node } of placed) {
    while (nodes.length < at && taken < rest.length) nodes.push(rest[taken++]);
    if (nodes.length !== at) return;
    nodes.push(node);
  }
  return nodes.concat(rest.slice(taken));
}
