import { z } from "zod";
import { defaultLighting, type Project } from "./index";
import { environments } from "./environment";

export const solarStudySchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  date: z.iso.date(),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  utcOffsetMinutes: z.number().int().min(-720).max(840),
  northDegrees: z.number().min(-180).max(180),
  ground: z.boolean(),
});
export type SolarStudy = z.infer<typeof solarStudySchema>;
const radians = Math.PI / 180;
const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;

/** NOAA fractional-year approximation, geometric altitude (no refraction).
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 * North is -Z in plan; positive project north rotates clockwise towards +X. */
export function solarPosition(input: SolarStudy) {
  const study = solarStudySchema.parse(input);
  const instant = new Date(
    Date.parse(study.date + "T" + study.time + ":00Z") -
      60000 * study.utcOffsetMinutes,
  );
  const year = instant.getUTCFullYear();
  const start = new Date(instant);
  start.setUTCMonth(0, 1);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCFullYear(year + 1);
  const phase =
    (2 * Math.PI * (instant.getTime() - start.getTime() - 43200000)) /
    (end.getTime() - start.getTime());
  const c = Math.cos,
    s = Math.sin;
  const equation =
    229.18 *
    (0.000075 +
      0.001868 * c(phase) -
      0.032077 * s(phase) -
      0.014615 * c(2 * phase) -
      0.040849 * s(2 * phase));
  const decl =
    0.006918 -
    0.399912 * c(phase) +
    0.070257 * s(phase) -
    0.006758 * c(2 * phase) +
    0.000907 * s(2 * phase) -
    0.002697 * c(3 * phase) +
    0.00148 * s(3 * phase);
  const hourAngle =
    ((instant.getUTCHours() * 60 +
      instant.getUTCMinutes() +
      equation +
      4 * study.longitude) /
      4 -
      180) *
    radians;
  const lat = study.latitude * radians;
  const east = -c(decl) * s(hourAngle),
    north = s(decl) * c(lat) - c(decl) * c(hourAngle) * s(lat);
  const up = s(decl) * s(lat) + c(decl) * c(hourAngle) * c(lat);
  const elevation = Math.atan2(up, Math.hypot(east, north)) / radians;
  const azimuth = wrap(Math.atan2(east, north) / radians);
  const sceneAzimuth = wrap(360 - azimuth - study.northDegrees) - 180;
  return { azimuth, elevation, sceneAzimuth, daylight: elevation > 0 };
}

export function applySolarStudy(
  lighting: Project["lighting"],
  study: SolarStudy,
): NonNullable<Project["lighting"]> {
  const { elevation, sceneAzimuth, daylight } = solarPosition(study);
  const altitude = Math.max(0, Math.sin(elevation * radians));
  const preset = daylight ? (elevation < 12 ? "evening" : "day") : "night";
  const prev = lighting?.environment;
  return {
    ...(lighting ?? defaultLighting),
    solarStudy: { ...study },
    environment: {
      ...prev,
      ...environments[preset],
      hour: undefined,
      sky: true,
      studyGround: study.ground,
      sunAzimuth: sceneAzimuth,
      sunElevation: Math.max(0, elevation),
      sunIntensity: daylight ? 0.4 + 3 * altitude : 0,
      sunKelvin: daylight
        ? Math.round(2200 + 3600 * Math.min(1, altitude * 3))
        : 5500,
    },
  };
}
