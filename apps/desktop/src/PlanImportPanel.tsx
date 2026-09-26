import { t as uiText } from "../../../packages/i18n";
import { useState, useEffect, useRef } from "react";
import { planRooms, type PlanRect } from "../../../packages/document/plan";
import type { Project } from "../../../packages/document";
import { roomNodes } from "./templates";
import { NumberField } from "./Fields";
import { readPlanImage } from "./plan-image";
import { planReference } from "./plan-reference";
import { Vector3 } from "three";
import { wallMatrix } from "../../../packages/scene-core/architecture";
import { defaultRoom } from "../../../packages/document";
export function PlanImportPanel({
  onCreate,
}: {
  onCreate: (nodes: Project["nodes"], resources: Project["resources"]) => void;
}) {
  const [image, setImage] = useState<{
      url: string;
      width: number;
      height: number;
    } | null>(null),
    [calibration, setCalibration] = useState<[number, number][]>([]),
    [length, setLength] = useState(1),
    [rects, setRects] = useState<PlanRect[]>([]),
    [mode, setMode] = useState<"scale" | "rooms" | "walls" | "check">("scale"),
    [start, setStart] = useState<[number, number] | null>(null),
    [draft, setDraft] = useState<PlanRect | null>(null),
    [height, setHeight] = useState(2.7),
    [thickness, setThickness] = useState(0.15),
    [combine, setCombine] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const svg = useRef<SVGSVGElement>(null);
  const [checkPoints, setCheckPoints] = useState<[number, number][]>([]);
  const [checkLength, setCheckLength] = useState(1);
  const [segments, setSegments] = useState<
      { a: [number, number]; b: [number, number] }[]
    >([]),
    [corner, setCorner] = useState<[number, number] | null>(null),
    [keepReference, setKeepReference] = useState(true);
  const [file, setFile] = useState<File | null>(null),
    [page, setPage] = useState(1),
    [pages, setPages] = useState(1);
  const loadImage = async (source: File, pageNumber: number) => {
    setBusy(true);
    setError("");
    try {
      const result = await readPlanImage(source, pageNumber);
      setImage({
        url: URL.createObjectURL(result.blob),
        width: result.width,
        height: result.height,
      });
      setFile(source);
      setPages(result.pages);
      setPage(pageNumber);
      setCalibration([]);
      setCheckPoints([]);
      setRects([]);
      setSegments([]);
      setCorner(null);
      setStart(null);
      setDraft(null);
      setMode("scale");
    } catch (error) {
      setError(String(error));
    } finally {
      setBusy(false);
    }
  };
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image.url);
    },
    [image],
  );
  const pixelLength =
    calibration.length === 2
      ? Math.hypot(
          calibration[0][0] - calibration[1][0],
          calibration[0][1] - calibration[1][1],
        )
      : 0;
  const scale = pixelLength >= 1 && length > 0 ? length / pixelLength : 0;
  const point = (e: React.PointerEvent) => {
    const p = svg.current!.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const local = p.matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return [
      Math.max(0, Math.min(image!.width, local.x)),
      Math.max(0, Math.min(image!.height, local.y)),
    ] as [number, number];
  };
  return (
    <div className="plan-import">
      <label className="plan-file">
        {uiText("Plano PNG, JPG o PDF")}<input
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf,.pdf"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            void loadImage(file, 1);
          }}
        />
      </label>
      {pages > 1 && (
        <label>
          {uiText("Página del PDF")}<select
            value={page}
            disabled={busy}
            onChange={(e) => {
              if (file) void loadImage(file, Number(e.target.value));
            }}
          >
            {Array.from({ length: pages }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} {" "}{uiText("de")}{" "}{pages}
              </option>
            ))}
          </select>
          <small>{uiText("Cambiar de página reinicia el calco de este panel.")}</small>
        </label>
      )}
      {image && (
        <>
          <div className="row">
            <button
              disabled={!scale}
              aria-pressed={mode === "check"}
              onClick={() => {
                setMode("check");
                setCheckPoints([]);
              }}
            >
              {uiText("Comprobar otra medida")}</button>
            <button
              aria-pressed={mode === "walls"}
              disabled={!scale}
              onClick={() => {
                setMode("walls");
                setCorner(null);
              }}
            >
              {uiText("Calcar tabiques")}</button>
            {mode === "walls" && (
              <button onClick={() => setCorner(null)}>{uiText("Terminar trazado")}</button>
            )}
            <button
              aria-pressed={mode === "scale"}
              onClick={() => {
                setMode("scale");
                setCorner(null);
                setCalibration([]);
              }}
            >
              {uiText("1 · Marcar medida conocida")}</button>
            <button
              aria-pressed={mode === "rooms"}
              disabled={!scale}
              onClick={() => setMode("rooms")}
            >
              {uiText("2 · Dibujar espacios")}</button>
            <NumberField
              label={uiText("Longitud de referencia")}
              unit="m"
              value={length}
              onChange={(n) => {
                if (n <= 0 || n > 120) throw Error(uiText("Medida entre 0 y 120 m"));
                setLength(n);
              }}
            />
          </div>
          <p>
            {mode === "check"
              ? uiText("Marca dos puntos de otra distancia conocida para comprobar que el plano no está deformado.")
              : mode === "scale"
                ? uiText("Marca los dos extremos de una distancia conocida e introduce su longitud real.")
                : mode === "walls"
                  ? uiText("Marca cada esquina del tabique. Admite ángulos libres; termina el trazado antes de empezar otro.")
                  : uiText("Arrastra un rectángulo por cada espacio interior. Puedes unirlos para crear una estancia con varias zonas.")}
          </p>
          <svg
            ref={svg}
            className="plan-canvas"
            viewBox={`0 0 ${image.width} ${image.height}`}
            onPointerDown={(e) => {
              if (busy) return;
              const p = point(e);
              if (mode === "check") {
                setCheckPoints((c) => (c.length < 2 ? [...c, p] : [p]));
                return;
              }
              if (mode === "walls") {
                if (
                  corner &&
                  Math.hypot(p[0] - corner[0], p[1] - corner[1]) * scale >=
                    0.1 &&
                  segments.length < 100
                )
                  setSegments((v) => [...v, { a: corner, b: p }]);
                setCorner(p);
                return;
              }
              if (mode === "scale") {
                setCalibration((c) => (c.length < 2 ? [...c, p] : [p]));
                return;
              }
              e.currentTarget.setPointerCapture(e.pointerId);
              setStart(p);
            }}
            onPointerMove={(e) => {
              if (!start) return;
              const p = point(e);
              setDraft({
                x: Math.min(start[0], p[0]),
                y: Math.min(start[1], p[1]),
                width: Math.abs(start[0] - p[0]),
                height: Math.abs(start[1] - p[1]),
              });
            }}
            onPointerUp={(e) => {
              if (
                draft &&
                draft.width * scale >= 0.5 &&
                draft.height * scale >= 0.5 &&
                rects.length < 32
              )
                setRects((r) => [...r, draft]);
              setStart(null);
              setDraft(null);
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            onPointerCancel={() => {
              setStart(null);
              setDraft(null);
            }}
          >
            <image href={image.url} width={image.width} height={image.height} />
            {checkPoints.length === 2 && (
              <line
                x1={checkPoints[0][0]}
                y1={checkPoints[0][1]}
                x2={checkPoints[1][0]}
                y2={checkPoints[1][1]}
                stroke="#387db7"
                strokeWidth={3}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {segments.map((s, i) => (
              <line
                key={`wall-${i}`}
                x1={s.a[0]}
                y1={s.a[1]}
                x2={s.b[0]}
                y2={s.b[1]}
                stroke="#2565af"
                strokeWidth={4}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {corner && (
              <circle
                cx={corner[0]}
                cy={corner[1]}
                r={Math.max(4, image.width / 200)}
                fill="#2565af"
              />
            )}
            {[...rects, ...(draft ? [draft] : [])].map((r, i) => (
              <g key={i}>
                <rect
                  x={r.x}
                  y={r.y}
                  width={r.width}
                  height={r.height}
                  fill="#4b9a7160"
                  stroke="#287b4c"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={r.x + 4}
                  y={r.y + 20}
                  fill="#10251a"
                  fontSize={Math.max(14, image.width / 65)}
                >
                  {i + 1}
                </text>
              </g>
            ))}
            {calibration.length === 2 && (
              <line
                x1={calibration[0][0]}
                y1={calibration[0][1]}
                x2={calibration[1][0]}
                y2={calibration[1][1]}
                stroke="#e16b25"
                strokeWidth={3}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {calibration.map((p, i) => (
              <circle
                key={i}
                cx={p[0]}
                cy={p[1]}
                r={Math.max(4, image.width / 250)}
                fill="#e16b25"
              />
            ))}
          </svg>
          {checkPoints.length === 2 && (
            <div className="row">
              <NumberField
                label={uiText("Segunda medida conocida")}
                unit="m"
                min={0.01}
                max={200}
                value={checkLength}
                onChange={setCheckLength}
              />
              <p role="status">
                {uiText("En el plano:")}{" "}
                {(
                  Math.hypot(
                    checkPoints[0][0] - checkPoints[1][0],
                    checkPoints[0][1] - checkPoints[1][1],
                  ) * scale
                ).toFixed(3)}{" "}
                {uiText("m · Diferencia:")}{" "}
                {(
                  (100 *
                    Math.abs(
                      Math.hypot(
                        checkPoints[0][0] - checkPoints[1][0],
                        checkPoints[0][1] - checkPoints[1][1],
                      ) *
                        scale -
                        checkLength,
                    )) /
                  checkLength
                ).toFixed(1)}{" "}
                %
              </p>
            </div>
          )}
          <div className="row">
            <NumberField
              label={uiText("Altura")}
              unit="m"
              value={height}
              onChange={setHeight}
            />
            <NumberField
              label={uiText("Espesor de paredes")}
              unit="m"
              value={thickness}
              onChange={setThickness}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={combine}
                onChange={(e) => setCombine(e.target.checked)}
              />
              {uiText("Un único espacio conectado")}</label>
            <button
              disabled={mode === "walls" ? !segments.length : !rects.length}
              onClick={() => {
                if (mode === "walls") {
                  setSegments((s) => s.slice(0, -1));
                  setCorner(null);
                } else setRects((r) => r.slice(0, -1));
              }}
            >
              {uiText("Quitar último")}</button>
          </div>
          <p className="field-help">
            {uiText("Revisa los contornos antes de crear. Después puedes editar medidas, conectar estancias y añadir puertas o ventanas desde el inspector.")}</p>
          <div className="budget-footer">
            <label className="check">
              <input
                type="checkbox"
                checked={keepReference}
                onChange={(e) => setKeepReference(e.target.checked)}
              />
              {uiText("Conservar plano calibrado · disponible en Medir y seccionar")}</label>
            <span>
              {rects.length} {" "}{uiText("espacios ·")}{" "}{segments.length} {" "}{uiText("tabiques ·")}{" "}
              {scale > 0
                ? uiText("{0} cm/píxel", [(scale * 100).toFixed(2)])
                : uiText("Sin calibrar")}
            </span>
            <button
              className="primary"
              disabled={
                busy ||
                (!rects.length && !segments.length && !keepReference) ||
                !scale
              }
              onClick={() => {
                setBusy(true);
                setError("");
                void (async () => {
                  const rooms = rects.length
                      ? planRooms(
                          rects,
                          scale,
                          [image.width / 2, image.height / 2],
                          height,
                          thickness,
                          combine,
                        )
                      : [],
                    nodes: Project["nodes"] = [],
                    resources: Project["resources"] = {};
                  for (const [i, r] of rooms.entries()) {
                    const part = await roomNodes(r.config);
                    const root = part.nodes.find((n) => n.id === part.rootId)!;
                    root.name = combine
                      ? "Espacio del plano"
                      : `Estancia ${i + 1}`;
                    root.matrix[12] = r.position[0];
                    root.matrix[14] = r.position[2];
                    nodes.push(...part.nodes);
                    Object.assign(resources, part.resources);
                  }
                  if (segments.length) {
                    const part = await roomNodes({
                      ...defaultRoom,
                      height,
                      thickness,
                    });
                    const source = part.nodes.find(
                      (n) => n.surfaceRole === "north",
                    )!;
                    const worldPoint = (p: [number, number]) =>
                      new Vector3(
                        (p[0] - image.width / 2) * scale,
                        0,
                        (p[1] - image.height / 2) * scale,
                      );
                    for (const [i, segment] of segments.entries()) {
                      const a = worldPoint(segment.a),
                        b = worldPoint(segment.b),
                        wall = structuredClone(source);
                      wall.id = crypto.randomUUID();
                      wall.parentId = null;
                      wall.name = `Tabique ${i + 1}`;
                      wall.surfaceRole = "wall";
                      wall.locked = false;
                      wall.matrix = wallMatrix(
                        a,
                        b,
                        height,
                        thickness,
                      ).toArray();
                      wall.wallConfig = {
                        length: a.distanceTo(b),
                        height,
                        thickness,
                      };
                      nodes.push(wall);
                    }
                    Object.assign(resources, part.resources);
                  }
                  if (keepReference) {
                    const reference = await planReference(image, scale, length);
                    nodes.push(...reference.nodes);
                    Object.assign(resources, reference.resources);
                  }
                  onCreate(nodes, resources);
                })()
                  .catch((e) => setError(String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {busy ? uiText("Creando geometría…") : uiText("Crear desde el plano")}
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
