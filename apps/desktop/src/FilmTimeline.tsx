import { t as uiText } from "../../../packages/i18n";
import { useRef, useState } from "react";
import type { Shot } from "../../../packages/document/film";

export function FilmTimeline({
  shots,
  change,
  seek,
  time,
}: {
  shots: Shot[];
  change: (shots: Shot[]) => void;
  seek: (time: number) => void;
  time: number;
}) {
  const [scale, setScale] = useState(24),
    [resize, setResize] = useState<{ id: string; duration: number } | null>(
      null,
    );
  const drag = useRef<{ id: string; x: number; duration: number } | null>(null);
  let elapsed = 0;
  return (
    <div className="film-timeline">
      <div className="row">
        <strong>{uiText("Secuencia")}</strong>
        <label>
          {uiText("Escala")}
          <select
            aria-label={uiText("Escala de secuencia")}
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
          >
            <option value={12}>{uiText("Compacta")}</option>
            <option value={24}>{uiText("Normal")}</option>
            <option value={48}>{uiText("Detalle")}</option>
          </select>
        </label>
      </div>
      <div className="film-track-scroll">
        <div
          className="film-track"
          role="list"
          aria-label={uiText("Planos de la secuencia")}
        >
          <div
            className="film-playhead"
            style={{ left: time * scale }}
            aria-hidden="true"
          />
          {shots
            .filter((s) => s.enabled)
            .map((shot) => {
              const start = elapsed;
              elapsed += shot.duration;
              return (
                <div
                  className="film-clip"
                  key={shot.id}
                  role="listitem"
                  style={{
                    width:
                      (resize?.id === shot.id
                        ? resize.duration
                        : shot.duration) * scale,
                  }}
                  draggable={!resize}
                  onDragStart={(e) =>
                    e.dataTransfer.setData(
                      "application/x-atelier-shot",
                      shot.id,
                    )
                  }
                  onDragOver={(e) => {
                    if (
                      e.dataTransfer.types.includes(
                        "application/x-atelier-shot",
                      )
                    )
                      e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData(
                        "application/x-atelier-shot",
                      ),
                      source = shots.find((s) => s.id === id);
                    if (!source || id === shot.id) return;
                    const next = shots.filter((s) => s.id !== id);
                    next.splice(
                      next.findIndex((s) => s.id === shot.id),
                      0,
                      source,
                    );
                    change(next);
                  }}
                >
                  <button title={shot.name} onClick={() => seek(start)}>
                    <span>{shot.name}</span>
                    <small>
                      {start.toFixed(1)} {uiText("s ·")}{" "}
                      {(resize?.id === shot.id
                        ? resize.duration
                        : shot.duration
                      ).toFixed(1)}{" "}
                      s
                    </small>
                  </button>
                  {(shot.events ?? []).map((e) => (
                    <button
                      key={e.id}
                      className="film-event-marker"
                      title={uiText("{0} · {1} s", [
                        e.kind === "variant"
                          ? "Variante"
                          : e.kind === "light"
                            ? "Luz"
                            : "Interacción",
                        e.at,
                      ])}
                      style={{ left: e.at * scale }}
                      onClick={() => seek(start + e.at)}
                      aria-label={uiText("Ir al evento a {0} segundos", [e.at])}
                    />
                  ))}
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label={uiText("Duración de {0}", [shot.name])}
                    aria-valuemin={1}
                    aria-valuemax={30}
                    aria-valuenow={
                      resize?.id === shot.id ? resize.duration : shot.duration
                    }
                    className="film-trim"
                    onKeyDown={(e) => {
                      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
                      e.preventDefault();
                      const duration = Math.max(
                        1,
                        Math.min(
                          30,
                          shot.duration +
                            (e.key === "ArrowRight" ? 1 : -1) *
                              (e.shiftKey ? 1 : 0.1),
                        ),
                      );
                      change(
                        shots.map((s) =>
                          s.id === shot.id
                            ? {
                                ...s,
                                duration,
                                events: s.events?.map((v) => ({
                                  ...v,
                                  at: Math.min(v.at, duration),
                                })),
                              }
                            : s,
                        ),
                      );
                    }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      drag.current = {
                        id: shot.id,
                        x: e.clientX,
                        duration: shot.duration,
                      };
                      setResize({ id: shot.id, duration: shot.duration });
                    }}
                    onPointerMove={(e) => {
                      if (drag.current?.id === shot.id)
                        setResize({
                          id: shot.id,
                          duration:
                            Math.round(
                              Math.max(
                                1,
                                Math.min(
                                  30,
                                  drag.current.duration +
                                    (e.clientX - drag.current.x) / scale,
                                ),
                              ) * 10,
                            ) / 10,
                        });
                    }}
                    onPointerUp={(e) => {
                      if (drag.current?.id !== shot.id) return;
                      const duration = resize?.duration ?? shot.duration;
                      drag.current = null;
                      setResize(null);
                      e.currentTarget.releasePointerCapture(e.pointerId);
                      if (duration !== shot.duration)
                        change(
                          shots.map((s) =>
                            s.id === shot.id
                              ? {
                                  ...s,
                                  duration,
                                  events: s.events?.map((v) => ({
                                    ...v,
                                    at: Math.min(v.at, duration),
                                  })),
                                }
                              : s,
                          ),
                        );
                    }}
                    onPointerCancel={() => {
                      drag.current = null;
                      setResize(null);
                    }}
                  />
                </div>
              );
            })}
        </div>
      </div>
      <small>
        {uiText(
          "Arrastra un plano para ordenar. Arrastra su borde derecho o usa las flechas sobre el borde para ajustar su duración.",
        )}
      </small>
    </div>
  );
}
