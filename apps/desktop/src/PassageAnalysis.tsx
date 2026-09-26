import { t as uiText } from "../../../packages/i18n";
import { useEffect, useRef, useState } from "react";
import type { Project } from "../../../packages/document";
import type { BuiltScene } from "../../../packages/viewer-runtime/Viewport";
import {
  passageMap,
  openingCollisions,
  type PassageMap,
  type OpeningCollision,
} from "../../../packages/scene-core/accessibility-scan";
import { NumberField } from "./Fields";
export function PassageAnalysis({
  doc,
  built,
  width,
}: {
  doc: Project;
  built: BuiltScene | null;
  width: number;
}) {
  const [floor, setFloor] = useState(0),
    [map, setMap] = useState<PassageMap | null>(null),
    [collisions, setCollisions] = useState<OpeningCollision[]>([]),
    [openingsChecked, setOpeningsChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState(0);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    abort.current?.abort();
    setBusy(false);
    setMap(null);
    setCollisions([]);
    setOpeningsChecked(false);
  }, [doc, width]);
  const analyze = async (kind: "passage" | "opening") => {
    if (!built) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError("");
    setProgress(0);
    try {
      if (kind === "passage") {
        const result = await passageMap(
          built.group,
          floor,
          width,
          controller.signal,
          setProgress,
        );
        if (!controller.signal.aborted) setMap(result);
      } else {
        const result = await openingCollisions(
          doc,
          built.group,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setCollisions(result);
          setOpeningsChecked(true);
        }
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(String(e));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return (
    <details>
      <summary>{uiText("Continuidad de paso y apertura")}</summary>
      <NumberField
        label={uiText("Cota del suelo")}
        unit="m"
        value={floor}
        onChange={(n) => {
          setFloor(n);
          setMap(null);
        }}
      />
      <div className="row">
        <button
          disabled={!built || busy}
          onClick={() => void analyze("passage")}
        >
          {uiText("Analizar volumen de paso")}
        </button>
        <button
          disabled={!built || busy}
          onClick={() => void analyze("opening")}
        >
          {uiText("Revisar puertas y cajones")}
        </button>
        {busy && (
          <button
            onClick={() => {
              abort.current?.abort();
              setBusy(false);
            }}
          >
            {uiText("Cancelar")}
          </button>
        )}
      </div>
      {busy && (
        <progress
          value={progress || undefined}
          max={1}
          aria-label={uiText("Análisis de circulación")}
        />
      )}
      {error && <p role="alert">{error}</p>}
      {map && (
        <>
          <p>
            {map.regions} {uiText("zonas transitables separadas ·")}{" "}
            {map.freeArea.toFixed(2)} {uiText("m² de posiciones libres.")}
          </p>
          <svg
            className="passage-map"
            viewBox={`0 0 ${map.width} ${map.depth}`}
            role="img"
            aria-label={uiText(
              "Mapa de continuidad. Verde: volumen libre. Rojo: volumen bloqueado.",
            )}
          >
            {["#c56561", "#418772", "#51999c", "#84944f", "#7792b0"].map(
              (color, index) => (
                <path
                  key={color}
                  fill={color}
                  d={map.cells
                    .flatMap((v, i) =>
                      v !== -1 && (v < 0 ? 0 : 1 + ((v - 1) % 4)) === index
                        ? [
                            `M${i % map.width} ${Math.floor(i / map.width)}h1.01v1.01h-1.01Z`,
                          ]
                        : [],
                    )
                    .join("")}
                />
              ),
            )}
          </svg>
        </>
      )}
      {openingsChecked && !collisions.length && (
        <p role="status">
          {uiText(
            "No se han detectado interferencias en las aperturas configuradas.",
          )}
        </p>
      )}
      {collisions.map((c, i) => (
        <p key={i}>
          {c.name} → {c.targetName}
          {uiText(": interferencia al")} {Math.round(c.fraction * 100)}{" "}
          {uiText("% de apertura.")}
        </p>
      ))}
      <small>
        {uiText(
          "Muestreo de paso cada 15 cm con altura libre de 1,75 m y el ancho elegido. Las zonas de distinto color no conectan con este volumen. Aperturas: pasos de 2° o 2 cm, incluida la posición cerrada. Es una revisión geométrica; no certifica normativa.",
        )}
      </small>
    </details>
  );
}
