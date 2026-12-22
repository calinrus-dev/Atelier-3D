import { z } from "zod";
const vec = z.tuple([
  z.number().finite().min(-1000).max(1000),
  z.number().finite().min(-1000).max(1000),
  z.number().finite().min(-1000).max(1000),
]);
export const lightSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(100),
  roomId: z.string().nullable(),
  kind: z.enum(["point", "spot", "area"]),
  width: z.number().min(0.05).max(30).optional(),
  height: z.number().min(0.05).max(30).optional(),
  position: vec,
  target: vec,
  kelvin: z.number().min(1800).max(10000),
  lumens: z.number().min(0).max(20000),
  range: z.number().min(0.5).max(100),
  angle: z.number().min(5).max(85),
  enabled: z.boolean(),
  shadow: z.boolean(),
});
export const environmentSchema = z.object({
  studyGround: z.boolean().optional(),
  exteriorContext: z.enum(["none", "courtyard", "garden", "urban"]).optional(),
  hdrAsset: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  hdrIntensity: z.number().min(0).max(10).optional(),
  hdrRotation: z.number().min(-180).max(180).optional(),
  preset: z.enum(["studio", "day", "evening", "night"]),
  sunIntensity: z.number().min(0).max(8),
  sunAzimuth: z.number().min(-180).max(180),
  sunElevation: z.number().min(0).max(90),
  sunKelvin: z.number().min(1800).max(10000),
  ambient: z.number().min(0).max(2),
  reflections: z.number().min(0).max(2),
  hour: z.number().min(0).max(24).optional(),
  sky: z.boolean().optional(),
});
export type SceneLight = z.infer<typeof lightSchema>;
export type Environment = z.infer<typeof environmentSchema>;
export const environments: Record<Environment["preset"], Environment> = {
  studio: {
    preset: "studio",
    sunIntensity: 2.2,
    sunAzimuth: 39,
    sunElevation: 54,
    sunKelvin: 5500,
    ambient: 1.15,
    reflections: 0.3,
  },
  day: {
    preset: "day",
    sunIntensity: 3.2,
    sunAzimuth: 120,
    sunElevation: 48,
    sunKelvin: 5800,
    ambient: 0.35,
    reflections: 0.3,
  },
  evening: {
    preset: "evening",
    sunIntensity: 1.4,
    sunAzimuth: -100,
    sunElevation: 12,
    sunKelvin: 3000,
    ambient: 0.2,
    reflections: 0.18,
  },
  night: {
    preset: "night",
    sunIntensity: 0.05,
    sunAzimuth: 35,
    sunElevation: 55,
    sunKelvin: 8500,
    ambient: 0.04,
    reflections: 0.07,
  },
};
/** Artistic daylight cycle. No location/date or solar-position certification. */
export function environmentAtHour(hour: number): Environment {
  const h = Math.max(0, Math.min(24, hour)),
    day = Math.max(0, Math.sin(((h - 6) * Math.PI) / 12)),
    warm = 1 - Math.min(1, day * 3);
  return {
    preset: day > 0 ? "day" : "night",
    hour: h,
    sky: true,
    sunIntensity: day > 0 ? 0.3 + day * 3 : 0.04,
    sunAzimuth: (h / 24) * 360 - 180,
    sunElevation: day * 65,
    sunKelvin: day > 0 ? 5800 - warm * 2800 : 8500,
    ambient: 0.04 + day * 0.32,
    reflections: 0.07 + day * 0.23,
  };
}
