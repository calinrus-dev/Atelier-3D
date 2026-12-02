import { t as uiText } from "../i18n";
import "regenerator-runtime/runtime";
import {
  PDFDocument,
  degrees,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
  moveTo,
  lineTo,
  closePath,
  fill,
  setFillingRgbColor,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { Box3, Vector3 } from "three";
import type { Project } from "../document";
import { roomTiles } from "../document/spatial";
import { partitionQuantities, roomQuantities } from "./quantities";
import { measurementScene } from "./measurement-scene";
import { dimensionLine, resolveMeasurements } from "../document/dimensions";

export interface TechnicalPlanOptions {
  scale: 20 | 50 | 100;
  paper: "A4" | "A3";
}
export async function technicalPDF(
  doc: Project,
  options: TechnicalPlanOptions,
  fontBytes: ArrayBuffer,
) {
  const scene = measurementScene(doc);
  const quantities = roomQuantities(doc, scene);
  const partitions = partitionQuantities(doc, scene);
  const rooms = doc.nodes.filter((n) => quantities.some((q) => q.id === n.id));
  const dimensions = resolveMeasurements(doc).filter(
    (m) =>
      m.visible &&
      m.status === "ok" &&
      [m.anchorA, m.anchorB].every((ref) => !ref || scene.shown(ref.nodeId)) &&
      (m.projection === "plan" || Math.abs(m.a[1] - m.b[1]) < 0.001),
  );
  if (
    !rooms.length &&
    !partitions.length &&
    !dimensions.some((m) => m.projection === "plan")
  )
    throw Error(
      uiText(
        "No hay estancias con medidas para generar el plano. Crea o calca una estancia primero.",
      ),
    );
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  // fontkit's CJK subset remapping drops glyphs. Keep large CJK fonts intact.
  const font = await pdf.embedFont(fontBytes, {
    subset: fontBytes.byteLength < 5_000_000,
  });
  pdf.setTitle(uiText("{0} · Planos 1:{1}", [doc.name, options.scale]));
  pdf.setCreator("Atelier 3D");
  const mm = 72 / 25.4,
    width = (options.paper === "A3" ? 420 : 297) * mm,
    height = (options.paper === "A3" ? 297 : 210) * mm;
  const margin = 16 * mm,
    top = height - 30 * mm,
    bottom = 30 * mm,
    ink = rgb(0.12, 0.16, 0.19),
    gray = rgb(0.43, 0.46, 0.49),
    blue = rgb(0.2, 0.45, 0.65);
  const k = (1000 * mm) / options.scale,
    areaWidth = width - 2 * margin,
    areaHeight = top - bottom;
  const { world } = scene;
  const floorLevel = (y: number) => Math.round(y * 1000) / 1000;
  const levels = [
    ...new Set(
      [
        ...quantities,
        ...partitions,
        ...dimensions.filter((m) => m.projection === "plan"),
      ].map((r) => floorLevel(r.elevation)),
    ),
  ].sort((a, b) => a - b);
  for (const level of levels) {
    const group = rooms.filter(
      (n) => floorLevel(world(n.id).elements[13]) === level,
    );
    const walls = partitions.filter(
      (wall) => floorLevel(wall.elevation) === level,
    );
    const points = group.flatMap((n) =>
      roomTiles(n.roomConfig!).edges.flatMap((e) => [
        new Vector3(e.x, 0, e.z).applyMatrix4(world(n.id)),
        new Vector3(
          e.x + (e.horizontal ? e.length : 0),
          0,
          e.z + (e.horizontal ? 0 : e.length),
        ).applyMatrix4(world(n.id)),
      ]),
    );
    for (const wall of walls) points.push(...wall.corners);
    const annotations = dimensions.filter(
      (m) => floorLevel(m.elevation) === level,
    );
    for (const m of annotations) {
      const { a, b, start, end } = dimensionLine(m, level);
      points.push(a, b, start, end);
    }
    const bounds = new Box3().setFromPoints(points).expandByScalar(0.5);
    const { x: minX, z: minZ } = bounds.min,
      { x: maxX, z: maxZ } = bounds.max;
    const tileWidth = areaWidth / k,
      tileHeight = areaHeight / k,
      overlap = 0.2;
    const cols = Math.max(
        1,
        Math.ceil((maxX - minX - overlap) / (tileWidth - overlap)),
      ),
      rows = Math.max(
        1,
        Math.ceil((maxZ - minZ - overlap) / (tileHeight - overlap)),
      );
    if (cols * rows > 80)
      throw Error(
        uiText(
          "El plano requiere más de 80 hojas por planta. Elige una escala menor o papel A3.",
        ),
      );
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const page = pdf.addPage([width, height]);
        const text = (s: string, x: number, y: number, size = 9) => {
          s = s.replaceAll(
            "²",
            font.getCharacterSet().includes(178) ? "²" : "^2",
          );
          const maxWidth = width - margin - x;
          while (s.length > 1 && font.widthOfTextAtSize(s, size) > maxWidth)
            s = s.slice(0, -2) + "…";
          page.drawText(s, { x, y, size, font, color: ink });
        };
        text(doc.name, margin, height - 15 * mm, 15);
        text(
          uiText("Cota {0} m · 1:{1} · {2} · Hoja {3}/{4}", [
            level.toFixed(2),
            options.scale,
            options.paper,
            row * cols + col + 1,
            rows * cols,
          ]),
          margin,
          height - 21 * mm,
        );
        const offsetX =
            minX +
            col * (tileWidth - overlap) -
            (cols === 1 ? (tileWidth - (maxX - minX)) / 2 : 0),
          offsetZ =
            minZ +
            row * (tileHeight - overlap) -
            (rows === 1 ? (tileHeight - (maxZ - minZ)) / 2 : 0);
        const projected = (p: Vector3) => ({
          x: margin + (p.x - offsetX) * k,
          y: top - (p.z - offsetZ) * k,
        });
        page.pushOperators(
          pushGraphicsState(),
          rectangle(margin, bottom, areaWidth, areaHeight),
          clip(),
          endPath(),
        );
        for (const n of group) {
          const r = n.roomConfig!,
            m = world(n.id);
          const at = (x: number, z: number) =>
            projected(new Vector3(x, 0, z).applyMatrix4(m));
          for (const hole of r.slabOpenings ?? []) {
            if (hole.surface === "ceiling") continue;
            const corners = [
              at(hole.x, hole.z),
              at(hole.x + hole.width, hole.z),
              at(hole.x + hole.width, hole.z + hole.depth),
              at(hole.x, hole.z + hole.depth),
            ];
            for (let i = 0; i < 4; i++)
              page.drawLine({
                start: corners[i],
                end: corners[(i + 1) % 4],
                thickness: 0.6,
                color: gray,
                dashArray: [3, 2],
              });
            page.drawLine({
              start: corners[0],
              end: corners[2],
              thickness: 0.4,
              color: gray,
            });
            page.drawLine({
              start: corners[1],
              end: corners[3],
              thickness: 0.4,
              color: gray,
            });
          }
          for (const e of roomTiles(r).edges) {
            const enabled =
              r.walls[["north", "east", "south", "west"].indexOf(e.side)];
            const openings = (r.openings ?? [])
              .filter((o) => o.wall === e.id || o.wall === e.side)
              .sort((a, b) => a.offset - b.offset);
            const point = (u: number) =>
              at(e.x + (e.horizontal ? u : 0), e.z + (e.horizontal ? 0 : u));
            const line = (
              a: number,
              b: number,
              thickness: number,
              color = ink,
            ) => {
              if (b > a)
                page.drawLine({
                  start: point(a),
                  end: point(b),
                  thickness,
                  color,
                });
            };
            if (!enabled) {
              line(0, e.length, 0.3, gray);
              continue;
            }
            let start = 0;
            for (const o of openings) {
              line(start, o.offset, Math.max(0.7, r.thickness * k));
              if (o.kind === "window")
                line(o.offset, o.offset + o.width, 1, blue);
              else line(o.offset, o.offset + o.width, 0.2, gray);
              start = o.offset + o.width;
            }
            line(start, e.length, Math.max(0.7, r.thickness * k));
            const a = point(0),
              b = point(e.length),
              length = Math.hypot(b.x - a.x, b.y - a.y) / k;
            if (length > 0.7)
              text(
                uiText("{0} m", [length.toFixed(2)]),
                (a.x + b.x) / 2 + 3,
                (a.y + b.y) / 2 + 4,
                7,
              );
          }
          const centre = at(0, 0),
            q = quantities.find((q) => q.id === n.id)!;
          text(
            n.name,
            centre.x - font.widthOfTextAtSize(n.name, 9) / 2,
            centre.y,
            9,
          );
          const label = `${q.floorNet.toFixed(2)} m²`;
          text(
            label,
            centre.x - font.widthOfTextAtSize(label, 8) / 2,
            centre.y - 12,
            8,
          );
        }
        for (const wall of walls) {
          const [first, ...rest] = wall.corners.map(projected);
          page.pushOperators(
            pushGraphicsState(),
            setFillingRgbColor(ink.red, ink.green, ink.blue),
            moveTo(first.x, first.y),
            ...rest.map((p) => lineTo(p.x, p.y)),
            closePath(),
            fill(),
            popGraphicsState(),
          );
        }
        for (const d of annotations) {
          const { a, b, start, end } = dimensionLine(d, level);
          const pa = projected(start),
            pb = projected(end);
          if (d.projection === "plan" && d.offset) {
            for (const [witness, tip] of [
              [a, pa],
              [b, pb],
            ] as const) {
              page.drawLine({
                start: projected(witness),
                end: tip,
                thickness: 0.35,
                color: blue,
              });
              page.drawLine({
                start: { x: tip.x - 1.6, y: tip.y - 1.6 },
                end: { x: tip.x + 1.6, y: tip.y + 1.6 },
                thickness: 0.7,
                color: blue,
              });
            }
          }
          page.drawLine({ start: pa, end: pb, thickness: 0.6, color: blue });
          const caption =
            d.projection === "plan" && d.name
              ? `${d.name} · ${d.label}`
              : d.label;
          const middle = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
          if (
            middle.x < margin ||
            middle.x > width - margin ||
            middle.y < bottom ||
            middle.y > top
          )
            continue;
          let angle = Math.atan2(pb.y - pa.y, pb.x - pa.x);
          if (angle > Math.PI / 2) angle -= Math.PI;
          if (angle < -Math.PI / 2) angle += Math.PI;
          const ux = Math.cos(angle),
            uy = Math.sin(angle),
            half = font.widthOfTextAtSize(caption, 8) / 2;
          page.drawText(caption, {
            x: middle.x - half * ux - 4 * uy,
            y: middle.y - half * uy + 4 * ux,
            size: 8,
            font,
            color: blue,
            rotate: degrees((angle * 180) / Math.PI),
          });
        }
        page.pushOperators(popGraphicsState());
        page.drawRectangle({
          x: margin,
          y: bottom,
          width: areaWidth,
          height: areaHeight,
          borderColor: gray,
          borderWidth: 0.4,
        });
        const bar = options.scale === 20 ? 1 : options.scale === 50 ? 2 : 5;
        page.drawLine({
          start: { x: margin, y: 18 * mm },
          end: { x: margin + bar * k, y: 18 * mm },
          thickness: 2,
          color: ink,
        });
        text(`0`, margin, 14 * mm, 8);
        text(uiText("{0} m", [bar]), margin + bar * k - 8, 14 * mm, 8);
        text(
          uiText(
            "Imprimir al 100 %, sin ajustar a página. Medidas derivadas del proyecto.",
          ),
          margin,
          8 * mm,
          8,
        );
        text(
          uiText("Muro · Azul: ventana/cota · Aspa: hueco de forjado"),
          width - 270,
          18 * mm,
          8,
        );
      }
  }
  let page = pdf.addPage([width, height]),
    y = height - margin;
  const line = (value: string) => {
    value = value.replaceAll(
      "²",
      font.getCharacterSet().includes(178) ? "²" : "^2",
    );
    let remaining = value;
    while (remaining) {
      let end = remaining.length;
      while (
        end > 1 &&
        font.widthOfTextAtSize(remaining.slice(0, end), 10) > areaWidth
      )
        end--;
      if (end < remaining.length) {
        const space = remaining.lastIndexOf(" ", end);
        if (space > 0) end = space;
      }
      const text = remaining.slice(0, end);
      remaining = remaining.slice(end).trimStart();
      if (y < margin) {
        page = pdf.addPage([width, height]);
        y = height - margin;
      }
      page.drawText(text, { x: margin, y, font, size: 10, color: ink });
      y -= 19;
    }
  };
  line(uiText("{0} · Superficies", [doc.name]));
  line(
    uiText(
      "Estancia | suelo bruto / neto | caras interiores de pared brutas / netas (m²)",
    ),
  );
  for (const q of quantities)
    line(
      uiText("{0}: {1} / {2} | {3} / {4}", [
        q.name,
        q.floorGross.toFixed(2),
        q.floorNet.toFixed(2),
        q.wallsGross.toFixed(2),
        q.wallsNet.toFixed(2),
      ]),
    );
  for (const wall of partitions)
    line(
      uiText("Tabique · {0} · {1} m² por cara", [
        wall.room ? wall.room + " / " + wall.name : wall.name,
        wall.area.toFixed(2),
      ]),
    );
  line(
    uiText(
      "Suelo neto descuenta huecos de forjado; pared neta descuenta puertas y ventanas.",
    ),
  );
  line(
    uiText(
      "Los acabados de las dos caras de un muro compartido se computan por estancia.",
    ),
  );
  line(
    uiText(
      "No incluye superficies de geometría importada sin límites de estancia definidos.",
    ),
  );
  return pdf.save();
}
