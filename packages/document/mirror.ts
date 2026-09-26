import { z } from "zod";
export const mirrorSchema = z.object({
  enabled: z.boolean(),
  axis: z.enum(["auto", "x", "y", "z"]),
  reverse: z.boolean(),
});
