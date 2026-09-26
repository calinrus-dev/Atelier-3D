import { useState, useEffect, useRef } from "react";
import { planRooms, type PlanRect } from "../../../packages/document/plan";
import type { Project } from "../../../packages/document";
import { roomNodes } from "./templates";
import { NumberField } from "./Fields";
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
    [mode, setMode] = useState<"scale" | "rooms">("scale"),
    [start, setStart] = useState<[number, number] | null>(null),
    [draft, setDraft] = useState<PlanRect | null>(null),
    [height, setHeight] = useState(2.7),
    [thickness, setThickness] = useState(0.15),
    [combine, setCombine] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const svg = useRef<SVGSVGElement>(null);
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
        Imagen del plano
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setError("");
            void (async () => {
              if (file.size > 25 * 1024 * 1024)
                throw Error("La imagen supera 25 MB");
              const bitmap = await createImageBitmap(file);
              try {
                if (bitmap.width * bitmap.height > 16000000)
                  throw Error("La imagen supera 16 megapíxeles");
                setImage({
                  url: URL.createObjectURL(file),
                  width: bitmap.width,
                  height: bitmap.height,
                });
                setCalibration([]);
                setRects([]);
                setMode("scale");
              } finally {
                bitmap.close();
              }
            })().catch((e) => setError(String(e)));
          }}
        />
      </label>
      {image && (
        <>
          <div className="row">
            <button
              aria-pressed={mode === "scale"}
              onClick={() => {
                setMode("scale");
                setCalibration([]);
              }}
            >
              1 · Marcar medida conocida
            </button>
            <button
              aria-pressed={mode === "rooms"}
              disabled={!scale}
              onClick={() => setMode("rooms")}
            >
              2 · Dibujar espacios
            </button>
            <NumberField
              label="Longitud de referencia"
              unit="m"
              value={length}
              onChange={(n) => {
                if (n <= 0 || n > 120) throw Error("Medida entre 0 y 120 m");
                setLength(n);
              }}
            />
          </div>
          <p>
            {mode === "scale"
              ? "Marca los dos extremos de una distancia conocida e introduce su longitud real."
              : "Arrastra un rectángulo por cada espacio interior. Puedes unirlos para crear una estancia con varias zonas."}
          </p>
          <svg
            ref={svg}
            className="plan-canvas"
            viewBox={`0 0 ${image.width} ${image.height}`}
            onPointerDown={(e) => {
              if (busy) return;
              const p = point(e);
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
          <div className="row">
            <NumberField
              label="Altura"
              unit="m"
              value={height}
              onChange={setHeight}
            />
            <NumberField
              label="Espesor de paredes"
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
              Un único espacio conectado
            </label>
            <button
              disabled={!rects.length}
              onClick={() => setRects((r) => r.slice(0, -1))}
            >
              Quitar último
            </button>
          </div>
          <p className="field-help">
            Revisa los contornos antes de crear. Después puedes editar medidas,
            conectar estancias y añadir puertas o ventanas desde el inspector.
          </p>
          <div className="budget-footer">
            <span>
              {rects.length} espacios ·{" "}
              {scale > 0
                ? `${(scale * 100).toFixed(2)} cm/píxel`
                : "Sin calibrar"}
            </span>
            <button
              className="primary"
              disabled={busy || !rects.length || !scale}
              onClick={() => {
                setBusy(true);
                setError("");
                void (async () => {
                  const rooms = planRooms(
                      rects,
                      scale,
                      [image.width / 2, image.height / 2],
                      height,
                      thickness,
                      combine,
                    ),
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
                  onCreate(nodes, resources);
                })()
                  .catch((e) => setError(String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {busy ? "Creando geometría…" : "Crear desde el plano"}
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
