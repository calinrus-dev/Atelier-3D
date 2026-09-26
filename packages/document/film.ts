import { z } from "zod";
import { cameraSchema } from "./camera";
export const shotPresets = [
  "orbit-left",
  "orbit-right",
  "orbit-half",
  "orbit-full",
  "push-in",
  "pull-out",
  "slide-left",
  "slide-right",
  "rise",
  "descend",
  "top",
  "walk",
  "detail",
  "static",
  "saved",
  "path",
] as const;
export const shotSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(100),
  targetId: z.string().nullable(),
  preset: z.enum(shotPresets),
  duration: z.number().min(1).max(30),
  enabled: z.boolean(),
  transition: z.enum(["cut", "dissolve", "fade"]),
  height: z.number().min(0.5).max(30),
  angle: z.number().min(-180).max(180),
  distance: z.number().min(0.35).max(3),
  camera: cameraSchema.optional(),
  path: z.array(cameraSchema).min(2).max(60).optional(),
});
export const filmSchema = z.object({
  shots: z.array(shotSchema).max(60),
  soundtrack: z.boolean().optional(),
  volume: z.number().min(0).max(1).optional(),
});
export type Shot = z.infer<typeof shotSchema>;
export const filmDuration = (shots: readonly Shot[]) =>
  shots.filter((s) => s.enabled).reduce((n, s) => n + s.duration, 0);
export const shotLabels: Record<Shot["preset"], string> = {
  "orbit-left": "Órbita suave izquierda",
  "orbit-right": "Órbita suave derecha",
  "orbit-half": "Media órbita",
  "orbit-full": "Vuelta de producto",
  "push-in": "Acercamiento",
  "pull-out": "Alejamiento",
  "slide-left": "Desplazamiento izquierdo",
  "slide-right": "Desplazamiento derecho",
  rise: "Ascenso",
  descend: "Descenso",
  top: "Vista cenital",
  walk: "Paseo interior",
  detail: "Detalle",
  static: "Plano fijo",
  saved: "Cámara guardada",
  path: "Recorrido entre puntos",
};
export function makeShot(
  targetId: string | null,
  preset: Shot["preset"] = "orbit-left",
  name = shotLabels[preset],
): Shot {
  return {
    id: crypto.randomUUID(),
    name,
    targetId,
    preset,
    duration: 4,
    enabled: true,
    transition: "dissolve",
    height:
      preset === "walk"
        ? 1.65
        : preset === "detail"
          ? 1.2
          : preset === "top"
            ? 8
            : 5,
    angle: preset === "walk" ? 0 : 42,
    distance: 1,
  };
}
export const filmRecipes: {
  name: string;
  description: string;
  presets: Shot["preset"][];
}[] = [
  {
    name: "Visita breve",
    description: "Una entrada suave en cada estancia",
    presets: ["push-in"],
  },
  {
    name: "Visita completa",
    description: "General, recorrido interior y salida",
    presets: ["orbit-left", "walk", "pull-out"],
  },
  {
    name: "Espacios y distribución",
    description: "Cenital, vista a pie y plano general",
    presets: ["top", "walk", "orbit-right"],
  },
  {
    name: "Presentación de diseño",
    description: "Movimiento lateral y elevación",
    presets: ["slide-left", "rise"],
  },
  {
    name: "Catálogo de producto",
    description: "Vuelta completa y detalle cercano",
    presets: ["orbit-full", "detail"],
  },
  {
    name: "Antes de salir",
    description: "Plano fijo seguido de alejamiento",
    presets: ["static", "pull-out"],
  },
  {
    name: "Galería pausada",
    description: "Planos fijos enlazados por fundidos",
    presets: ["static"],
  },
  {
    name: "Recorrido dinámico",
    description: "Laterales y descenso",
    presets: ["slide-right", "descend"],
  },
];
