import { z } from "zod";
import type { Project } from "./index";
import { t as uiText } from "../i18n";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().min(1).max(180);
export const quoteSchema = z.object({
  scenarioId: id,
  label: z.string().min(1).max(80),
  currency: z.enum(["EUR", "USD", "GBP"]),
  total: z.number().finite().nonnegative(),
  unpriced: z.number().int().nonnegative(),
  sceneHash: hash,
  sourceHash: hash,
});
export const clientOfferSchema = z.object({
  version: z.literal(1),
  projectId: id,
  studio: z.string().trim().min(1).max(100),
  quotes: z.array(quoteSchema).min(1).max(12),
  revision: hash,
});
export const clientChoiceSchema = quoteSchema.extend({
  format: z.literal("atelier-client-choice"),
  version: z.literal(1),
  projectId: id,
  revision: hash,
});
export type ClientQuote = z.infer<typeof quoteSchema>;
export type ClientOffer = z.infer<typeof clientOfferSchema>;
export type ProposalReference = Pick<ClientOffer, "studio" | "revision"> & Pick<ClientQuote, "label">;
export type ClientChoice = z.infer<typeof clientChoiceSchema>;

/** JSON keys may be reordered by the native writer or by project migration. */
export async function contentHash(value: unknown): Promise<string> {
  const json = JSON.stringify(value, (_key, v) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(json),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
export function chooseQuote(
  offer: ClientOffer,
  quote: ClientQuote,
): ClientChoice {
  return {
    format: "atelier-client-choice",
    version: 1,
    projectId: offer.projectId,
    revision: offer.revision,
    ...quote,
  };
}
export async function readPublishedOffer(
  scene: Project,
  raw: unknown,
): Promise<ClientOffer | undefined> {
  if (raw === undefined) return;
  const parsed = clientOfferSchema.safeParse(raw);
  if (parsed.success) {
    const { revision, ...data } = parsed.data;
    if (
      data.projectId === scene.id &&
      (await contentHash(data)) === revision &&
      new Set(data.quotes.map((q) => q.scenarioId)).size === data.quotes.length
    ) {
      const verified = await Promise.all(
        data.quotes.map(async (q) => {
          const snapshot = scene.snapshots.find((s) => s.id === q.scenarioId);
          return (
            snapshot?.label === q.label &&
            (await contentHash(snapshot)) === q.sceneHash
          );
        }),
      );
      if (verified.every(Boolean)) return parsed.data;
    }
  }
  throw Error(uiText("La publicación no coincide con su revisión comercial."));
}
