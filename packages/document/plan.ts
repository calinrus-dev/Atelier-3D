import { t as uiText } from "../i18n";
import { defaultRoom, roomConfigSchema, type RoomConfig } from "./index";
import { validateRoomShape } from "./spatial";
export type PlanRect = { x: number; y: number; width: number; height: number };
export function planRooms(
  rects: PlanRect[],
  metresPerPixel: number,
  origin: [number, number],
  height: number,
  thickness: number,
  combine: boolean,
) {
  if (!Number.isFinite(metresPerPixel) || metresPerPixel <= 0)
    throw Error(uiText("Calibra la escala con una medida conocida"));
  if (!rects.length || rects.length > 32)
    throw Error(uiText("Marca entre 1 y 32 espacios"));
  const groups = combine ? [rects] : rects.map((r) => [r]);
  return groups.map((group) => {
    if (
      group.some(
        (r) =>
          ![r.x, r.y, r.width, r.height].every(Number.isFinite) ||
          r.width <= 0 ||
          r.height <= 0,
      )
    )
      throw Error(uiText("Hay un espacio sin dimensiones válidas"));
    const minX = Math.min(...group.map((r) => r.x)),
      minY = Math.min(...group.map((r) => r.y)),
      maxX = Math.max(...group.map((r) => r.x + r.width)),
      maxY = Math.max(...group.map((r) => r.y + r.height));
    const cx = (minX + maxX) / 2,
      cy = (minY + maxY) / 2;
    const config: RoomConfig = roomConfigSchema.parse({
      ...defaultRoom,
      width: (maxX - minX) * metresPerPixel,
      depth: (maxY - minY) * metresPerPixel,
      height,
      thickness,
      cells: combine
        ? group.map((r) => ({
            x: (r.x - cx) * metresPerPixel,
            z: (r.y - cy) * metresPerPixel,
            width: r.width * metresPerPixel,
            depth: r.height * metresPerPixel,
          }))
        : undefined,
    });
    validateRoomShape(config);
    return {
      config,
      position: [
        (cx - origin[0]) * metresPerPixel,
        0,
        (cy - origin[1]) * metresPerPixel,
      ] as [number, number, number],
    };
  });
}
