import { z } from "zod";
export const cameraSchema = z.object({
  position: z.tuple([
    z.number().finite(),
    z.number().finite(),
    z.number().finite(),
  ]),
  target: z.tuple([
    z.number().finite(),
    z.number().finite(),
    z.number().finite(),
  ]),
  fov: z.number().min(10).max(100),
  projection: z.enum(["perspective", "orthographic"]).optional(),
  verticalSpan: z.number().finite().positive().max(100000).optional(),
});
