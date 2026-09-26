import { z } from "zod";
const point = z.tuple([
  z.number().finite().min(-10000).max(10000),
  z.number().finite().min(-10000).max(10000),
  z.number().finite().min(-10000).max(10000),
]);
export const sectionSchema = z.object({
  enabled: z.boolean(),
  axis: z.enum(["x", "y", "z"]),
  position: z.number().finite().min(-1000).max(1000),
  flip: z.boolean(),
});
export const measurementSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().max(120),
  a: point,
  b: point,
  visible: z.boolean(),
  tone: z.enum(["normal", "warning"]).optional(),
  unit: z.enum(["m", "cm", "mm"]).optional(),
});
export type Section = z.infer<typeof sectionSchema>;
export type Measurement = z.infer<typeof measurementSchema>;
export const defaultSection: Section = {
  enabled: false,
  axis: "y",
  position: 1.2,
  flip: false,
};
export const measuredDistance = (m: Pick<Measurement, "a" | "b">) =>
  Math.hypot(...m.a.map((v, i) => v - m.b[i]));
export function measurementLabel(m: Measurement) {
  const value = measuredDistance(m),
    unit = m.unit ?? "m";
  return `${(value * (unit === "mm" ? 1000 : unit === "cm" ? 100 : 1)).toFixed(unit === "mm" ? 0 : unit === "cm" ? 1 : 3)} ${unit}`;
}
