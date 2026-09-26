import { z } from "zod";
export const behaviorSchema = z.object({
  duration: z.number().min(0.05).max(10).optional(),
  kind: z.enum(["hinge", "slide", "spin", "switch"]),
  enabled: z.boolean(),
  active: z.boolean(),
  axis: z.enum(["x", "y", "z"]),
  pivot: z.tuple([
    z.number().finite().min(-100).max(100),
    z.number().finite().min(-100).max(100),
    z.number().finite().min(-100).max(100),
  ]),
  amount: z.number().finite().min(-360).max(360),
  period: z.number().finite().min(2).max(120),
  loop: z.boolean(),
  lightId: z.string().max(120).optional(),
});
export type Behavior = z.infer<typeof behaviorSchema>;
export const defaultBehavior: Behavior = {
  kind: "hinge",
  enabled: true,
  active: false,
  axis: "y",
  pivot: [0, 0, 0],
  amount: 90,
  period: 6,
  loop: false,
};
export function behaviorProgress(b: Behavior, time: number, active = b.active) {
  if (!b.enabled) return 0;
  if (b.kind === "spin")
    return active ? (Math.max(0, time) * b.amount * Math.PI) / 30 : 0;
  return b.loop
    ? (1 - Math.cos((Math.max(0, time) * Math.PI * 2) / b.period)) / 2
    : active
      ? 1
      : 0;
}
