import { z } from "zod";
export const measurementPointSchema = z.tuple([
  z.number().finite().min(-10000).max(10000),
  z.number().finite().min(-10000).max(10000),
  z.number().finite().min(-10000).max(10000),
]);
export const measurementAnchorSchema = z.object({
  nodeId: z.string().min(1).max(120),
  point: measurementPointSchema,
});
export type MeasurementPoint = z.infer<typeof measurementPointSchema>;
export const sectionSchema = z.object({
  enabled: z.boolean(),
  axis: z.enum(["x", "y", "z"]),
  position: z.number().finite().min(-1000).max(1000),
  flip: z.boolean(),
});
export const measurementSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().max(120),
  a: measurementPointSchema,
  b: measurementPointSchema,
  anchorA: measurementAnchorSchema.optional(),
  anchorB: measurementAnchorSchema.optional(),
  projection: z.enum(["spatial", "plan"]).optional(),
  offset: z.number().finite().min(-100).max(100).optional(),
  levelId: z.string().min(1).max(120).optional(),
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
export const measuredDistance = (
  m: Pick<Measurement, "a" | "b" | "projection">,
) =>
  Math.hypot(
    m.a[0] - m.b[0],
    m.projection === "plan" ? 0 : m.a[1] - m.b[1],
    m.a[2] - m.b[2],
  );
export function measurementLabel(m: Measurement) {
  const value = measuredDistance(m),
    unit = m.unit ?? "m";
  return `${(value * (unit === "mm" ? 1000 : unit === "cm" ? 100 : 1)).toFixed(unit === "mm" ? 0 : unit === "cm" ? 1 : 3)} ${unit}`;
}
