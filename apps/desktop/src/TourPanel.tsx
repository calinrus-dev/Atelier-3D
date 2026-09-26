import { t as uiText } from "../../../packages/i18n";
import { useEffect, useRef, useState } from "react";
import type { CameraState, Project } from "../../../packages/document";
import { makeShot } from "../../../packages/document/film";
import type { BuiltScene } from "../../../packages/viewer-runtime/Viewport";
import { connectWalkPoints } from "../../../packages/viewer-runtime/route";
import { NumberField } from "./Fields";
export type TourDraft = {
  points: CameraState[];
  duration: number;
  height: number;
};
export function TourPanel({
  getCamera,
  commit,
  draft,
  onDraft,
  built,
  views,
}: {
  built: BuiltScene | null;
  views: Project["views"];
  getCamera: () => CameraState;
  commit: (edit: (d: Project) => void) => void;
  draft: TourDraft;
  onDraft: (draft: TourDraft) => void;
}) {
  const { points, duration } = draft;
  const setPoints = (edit: (points: CameraState[]) => CameraState[]) =>
    onDraft({ ...draft, points: edit(points) });
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  return (
    <details className="architecture-panel">
      <summary>
        {uiText("Recorrido del piso")}{" "}
        <small>
          {points.length} {uiText("puntos")}
        </small>
      </summary>
      <p className="field-help">
        {uiText(
          "Entra en «Recorrer», sitúate en la entrada, puertas y estancias, y guarda cada punto. La cámara sigue esos tramos; el vídeo comprueba los obstáculos.",
        )}
      </p>
      <button
        disabled={busy || points.length >= 60}
        onClick={() => {
          onDraft({
            ...draft,
            points: [...points, structuredClone(getCamera())],
            height: points.length
              ? draft.height
              : Number(localStorage.getItem("atelier-eye-height")) || 1.65,
          });
          setMessage("");
        }}
      >
        {uiText("+ Guardar punto desde esta vista")}
      </button>
      {!!views?.some((v) => v.mode === "walk") && (
        <label>
          {uiText("Añadir vista guardada")}
          <select
            aria-label={uiText("Añadir vista al recorrido")}
            value=""
            disabled={busy || points.length >= 60}
            onChange={(e) => {
              const v = views.find((v) => v.id === e.target.value);
              if (v) setPoints((p) => [...p, structuredClone(v.camera)]);
            }}
          >
            <option value="">{uiText("Elegir punto…")}</option>
            {views
              .filter((v) => v.mode === "walk")
              .map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {points.map((p, i) => (
        <div className="tour-point" key={i}>
          <span>
            {uiText("Punto")} {i + 1} ·{" "}
            {p.position.map((v) => v.toFixed(1)).join(" / ")} m
          </span>
          <button
            aria-label={uiText("Subir punto {0}", [i + 1])}
            disabled={busy || i === 0}
            onClick={() =>
              setPoints((v) => {
                const n = [...v];
                [n[i - 1], n[i]] = [n[i], n[i - 1]];
                return n;
              })
            }
          >
            ↑
          </button>
          <button
            aria-label={uiText("Eliminar punto {0}", [i + 1])}
            disabled={busy}
            onClick={() => setPoints((v) => v.filter((_, j) => i !== j))}
          >
            ×
          </button>
        </div>
      ))}
      <button
        disabled={busy || points.length < 2 || !built}
        onClick={() => {
          const abort = new AbortController();
          request.current = abort;
          setBusy(true);
          setMessage("");
          setProgress(0);
          void connectWalkPoints(
            built!.group,
            points,
            draft.height,
            abort.signal,
            setProgress,
          )
            .then((route) => {
              if (!abort.signal.aborted) {
                onDraft({ ...draft, points: route });
                setMessage(
                  uiText("Ruta calculada: {0} puntos.", [route.length]),
                );
              }
            })
            .catch((e) => {
              if (!abort.signal.aborted) setMessage(String(e));
            })
            .finally(() => {
              if (!abort.signal.aborted) setBusy(false);
            });
        }}
      >
        {uiText("Buscar paso entre puntos")}
      </button>
      {busy && (
        <>
          <progress
            value={progress}
            max={1}
            aria-label={uiText("Cálculo de ruta")}
          />
          <button
            onClick={() => {
              request.current?.abort();
              setBusy(false);
            }}
          >
            {uiText("Cancelar cálculo")}
          </button>
        </>
      )}
      <NumberField
        label={uiText("Duración del recorrido")}
        unit="s"
        value={duration}
        onChange={(n) => {
          if (n < 1 || n > 30) throw Error();
          onDraft({ ...draft, duration: n });
        }}
      />
      <button
        disabled={busy || points.length < 2}
        onClick={() => {
          commit((d) => {
            d.film ??= { shots: [] };
            d.film.shots.push({
              ...makeShot(null, "path", "Recorrido del piso"),
              duration,
              height: draft.height,
              path: points,
            });
          });
          setMessage(
            uiText(
              "Añadido a Vídeo. Previsualiza el recorrido antes de exportar.",
            ),
          );
          setPoints(() => []);
        }}
      >
        {uiText("Añadir al vídeo")}
      </button>
      {message && (
        <p role="status" className="field-help">
          {message}
        </p>
      )}
    </details>
  );
}
