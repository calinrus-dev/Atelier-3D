import { create } from "zustand";
export type GraphicsProfile = "auto" | "economy" | "balanced" | "quality";
export const profileDpr = { economy: 1, balanced: 1.5, quality: 2 };
export function percentile(values: number[], fraction: number) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[
    Math.min(
      sorted.length - 1,
      Math.max(0, Math.ceil(sorted.length * fraction) - 1),
    )
  ];
}
export interface RenderMetrics {
  samples: number;
  cpu50: number | null;
  cpu95: number | null;
  gpu95: number | null;
  frame95: number | null;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  heapMB: number | null;
  dpr: number;
  gpuTimer: boolean;
  measuring: boolean;
  buildMs: number | null;
}
const saved =
  typeof localStorage === "undefined"
    ? "auto"
    : localStorage.getItem("atelier-graphics-profile");
export const useGraphics = create<{
  profile: GraphicsProfile;
  metrics: RenderMetrics | null;
  until: number;
  buildMs: number | null;
}>(() => ({
  profile: ["auto", "economy", "balanced", "quality"].includes(saved ?? "")
    ? (saved as GraphicsProfile)
    : "auto",
  metrics: null,
  until: 0,
  buildMs: null,
}));
export function setGraphicsProfile(profile: GraphicsProfile) {
  localStorage.setItem("atelier-graphics-profile", profile);
  useGraphics.setState({ profile });
}
export function measureRendering() {
  useGraphics.setState({ until: performance.now() + 10000 });
}
