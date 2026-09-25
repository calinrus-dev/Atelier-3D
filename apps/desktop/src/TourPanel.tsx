import { useState } from "react";
import type { CameraState, Project } from "../../../packages/document";
import { makeShot } from "../../../packages/document/film";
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
}: {
  getCamera: () => CameraState;
  commit: (edit: (d: Project) => void) => void;
  draft: TourDraft;
  onDraft: (draft: TourDraft) => void;
}) {
  const { points, duration } = draft;
  const setPoints = (edit: (points: CameraState[]) => CameraState[]) =>
    onDraft({ ...draft, points: edit(points) });
  const [message, setMessage] = useState("");
  return (
    <details className="architecture-panel">
      <summary>
        Recorrido del piso <small>{points.length} puntos</small>
      </summary>
      <p className="field-help">
        Entra en «Recorrer», sitúate en la entrada, puertas y estancias, y
        guarda cada punto. La cámara sigue esos tramos; el vídeo comprueba los
        obstáculos.
      </p>
      <button
        disabled={points.length >= 60}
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
        + Guardar punto desde esta vista
      </button>
      {points.map((p, i) => (
        <div className="tour-point" key={i}>
          <span>
            Punto {i + 1} · {p.position.map((v) => v.toFixed(1)).join(" / ")} m
          </span>
          <button
            aria-label={`Subir punto ${i + 1}`}
            disabled={i === 0}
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
            aria-label={`Eliminar punto ${i + 1}`}
            onClick={() => setPoints((v) => v.filter((_, j) => i !== j))}
          >
            ×
          </button>
        </div>
      ))}
      <NumberField
        label="Duración del recorrido"
        unit="s"
        value={duration}
        onChange={(n) => {
          if (n < 1 || n > 30) throw Error();
          onDraft({ ...draft, duration: n });
        }}
      />
      <button
        disabled={points.length < 2}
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
            "Añadido a Vídeo. Previsualiza el recorrido antes de exportar.",
          );
          setPoints(() => []);
        }}
      >
        Añadir al vídeo
      </button>
      {message && (
        <p role="status" className="field-help">
          {message}
        </p>
      )}
    </details>
  );
}
