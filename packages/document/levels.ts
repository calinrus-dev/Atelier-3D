import { t as uiText } from "../i18n";
import { cloneData } from "./clone";
import type { Project } from "./index";
export type Level = NonNullable<Project["levels"]>[number];
export function projectLevels(doc: Project): Level[] {
  const levels = cloneData(doc.levels ?? []);
  for (const n of doc.nodes.filter((n) => n.roomConfig)) {
    const elevation = Math.round(n.matrix[13] * 1000) / 1000;
    if (!levels.some((l) => Math.abs(l.elevation - elevation) < 0.001))
      levels.push({
        id: `level-${elevation}`,
        name:
          elevation === 0 ? "Planta baja" : `Planta ${elevation.toFixed(2)} m`,
        elevation,
      });
  }
  if (!levels.length)
    levels.push({ id: "level-0", name: uiText("Planta baja"), elevation: 0 });
  return levels.sort((a, b) => a.elevation - b.elevation);
}
export function ensureLevels(doc: Project) {
  doc.levels = projectLevels(doc);
  for (const n of doc.nodes.filter((n) => n.roomConfig))
    n.levelId = doc.levels.find(
      (l) => Math.abs(l.elevation - n.matrix[13]) < 0.001,
    )?.id;
}
export function assignLevel(doc: Project, roomIds: string[], levelId: string) {
  ensureLevels(doc);
  const level = doc.levels!.find((l) => l.id === levelId);
  if (!level) throw Error(uiText("Planta inexistente"));
  for (const room of doc.nodes.filter(
    (n) => roomIds.includes(n.id) && n.roomConfig,
  )) {
    for (const o of room.roomConfig!.openings ?? [])
      if (
        o.link &&
        doc.nodes.some(
          (n) =>
            !roomIds.includes(n.id) &&
            Math.abs(n.matrix[13] - level.elevation) > 0.001 &&
            n.roomConfig?.openings?.some((p) => p.link === o.link),
        )
      )
        throw Error(
          uiText(
            "Hay una puerta conectada a otra estancia. Mueve ambas a la misma planta o quita esa conexión.",
          ),
        );
  }
  for (const room of doc.nodes.filter(
    (n) => roomIds.includes(n.id) && n.roomConfig,
  )) {
    const delta = level.elevation - room.matrix[13];
    room.matrix[13] = level.elevation;
    room.levelId = levelId;
    for (const v of doc.views ?? [])
      if (v.roomId === room.id) {
        v.camera.position[1] += delta;
        v.camera.target[1] += delta;
      }
  }
}
