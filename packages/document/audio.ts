import { z } from "zod";
export const audioSchema = z.object({
  asset: z.string().regex(/^[a-f0-9]{64}$/),
  enabled: z.boolean(),
  loop: z.boolean(),
  volume: z.number().min(0).max(1),
  start: z.number().min(0).max(180),
  offset: z.number().min(0).max(180),
  distance: z.number().min(0.1).max(100),
});
export type AudioSource = z.infer<typeof audioSchema>;
