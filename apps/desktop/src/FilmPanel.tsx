import { t as uiText } from "../../../packages/i18n";
import { AudioPanel } from "./AudioPanel";
import { FilmTimeline } from "./FilmTimeline";
import { ShotEvents } from "./ShotEvents";
import { useEffect, useRef, useState } from "react";
import type { CameraState, Project } from "../../../packages/document";
import {
  roomRoots,
  architectureIds,
} from "../../../packages/document/organization";
import {
  filmDuration,
  filmRecipes,
  makeShot,
  shotLabels,
  shotPresets,
  type Shot,
} from "../../../packages/document/film";
import { AssetCache, buildScene } from "../../../packages/scene-core";
import {
  FilmRenderer,
  sampleFilm,
} from "../../../packages/viewer-runtime/cinema";
import { NumberField } from "./Fields";
function FilmPreview({
  document: doc,
  cache,
  aspect,
  seek,
  onTime,
}: {
  document: Project;
  cache: AssetCache;
  aspect: number;
  seek: { time: number; revision: number };
  onTime: (time: number) => void;
}) {
  const timeCallback = useRef(onTime);
  timeCallback.current = onTime;
  const canvas = useRef<HTMLCanvasElement>(null),
    renderer = useRef<FilmRenderer | null>(null),
    clock = useRef(0),
    playing = useRef(false);
  const [time, setTime] = useState(0),
    [active, setActive] = useState(false),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  useEffect(() => {
    clock.current = seek.time;
    setTime(seek.time);
    playing.current = false;
    setActive(false);
  }, [seek]);
  const shots = doc.film?.shots ?? [],
    duration = filmDuration(shots);
  useEffect(() => {
    let stopped = false,
      frame = 0,
      owned: Awaited<ReturnType<typeof buildScene>> | undefined,
      r: FilmRenderer | undefined,
      last = 0,
      drawnTime = -1,
      drawnAt = 0,
      stamp = 0;
    playing.current = false;
    setActive(false);
    setReady(false);
    setError("");
    clock.current = 0;
    setTime(0);
    if (!shots.some((s) => s.enabled)) return;
    void buildScene(doc, cache)
      .then(async (built) => {
        owned = built;
        if (stopped) {
          built.dispose();
          return;
        }
        r = new FilmRenderer(built, doc, shots, 640, Math.round(640 / aspect));
        renderer.current = r;
        await r.warm();
        if (stopped) return;
        setReady(true);
        const draw = (now: number) => {
          if (stopped) return;
          const delta = last ? Math.min((now - last) / 1000, 0.1) : 0;
          last = now;
          if (playing.current) {
            clock.current += delta;
            if (clock.current >= r!.duration) {
              clock.current = r!.duration;
              playing.current = false;
              setActive(false);
            }
          }
          const output = canvas.current;
          if (
            output &&
            clock.current !== drawnTime &&
            now - drawnAt >= 1000 / 30
          ) {
            output.width = r!.canvas.width;
            output.height = r!.canvas.height;
            try {
              output.getContext("2d")!.drawImage(r!.draw(clock.current), 0, 0);
              drawnTime = clock.current;
              drawnAt = now;
            } catch (e) {
              setError(String(e));
              playing.current = false;
              setActive(false);
              return;
            }
          }
          if (now - stamp > 100) {
            setTime(clock.current);
            timeCallback.current(clock.current);
            stamp = now;
          }
          frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
      })
      .catch((e) => {
        if (!stopped) setError(String(e));
      });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      renderer.current = null;
      r?.dispose();
      owned?.dispose();
    };
    // A new project revision invalidates the preview, including geometry and materials.
  }, [doc, cache, aspect]);
  const shot = renderer.current
    ? sampleFilm(renderer.current.plan, time).current.shot
    : undefined;
  return (
    <div className="film-preview">
      <div className="film-screen">
        <canvas
          ref={canvas}
          aria-label={uiText("Previsualización de la secuencia")}
        />
        {!ready && (
          <span>
            {error ||
              (!duration
                ? uiText("Activa o añade un plano")
                : uiText("Preparando previsualización…"))}
          </span>
        )}
      </div>
      <div className="film-playback">
        <button
          disabled={!ready}
          aria-label={
            active ? uiText("Pausar secuencia") : uiText("Reproducir secuencia")
          }
          onClick={() => {
            if (clock.current >= duration) clock.current = 0;
            playing.current = !playing.current;
            setActive(playing.current);
          }}
        >
          {active ? "Ⅱ" : "▶"}
        </button>
        <input
          aria-label={uiText("Tiempo de secuencia")}
          type="range"
          min="0"
          max={duration || 1}
          step=".02"
          value={time}
          disabled={!ready}
          onChange={(e) => {
            clock.current = Number(e.target.value);
            setTime(clock.current);
            playing.current = false;
            setActive(false);
          }}
        />
        <span>
          {time.toFixed(1)} / {duration.toFixed(1)} s
        </span>
      </div>
      <small>{shot?.name ?? uiText("Añade un plano para empezar")}</small>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function FilmPanel({
  commit,
  document: doc,
  cache,
  onChange,
  camera,
  aspect,
  onExport,
}: {
  document: Project;
  cache: AssetCache;
  onChange: (shots: Shot[]) => void;
  commit?: (edit: (d: Project) => void) => void;
  camera: CameraState;
  aspect: number;
  onExport: () => void;
}) {
  const rooms = roomRoots(doc.nodes),
    architecture = architectureIds(doc.nodes),
    shots = doc.film?.shots ?? [];
  const targets = doc.nodes.filter(
    (n) =>
      rooms.some((r) => r.id === n.id) ||
      n.catalogId ||
      (!architecture.has(n.id) && rooms.some((r) => r.id === n.parentId)),
  );
  const [time, setTime] = useState(0),
    [seek, setSeek] = useState({ time: 0, revision: 0 });
  const [ordered, setOrdered] = useState(rooms.map((r) => r.id)),
    [included, setIncluded] = useState(new Set(rooms.map((r) => r.id))),
    [preset, setPreset] = useState<Shot["preset"]>("orbit-left"),
    [target, setTarget] = useState(rooms[0]?.id ?? "");
  const edit = (id: string, value: Partial<Shot>) =>
    onChange(shots.map((s) => (s.id === id ? { ...s, ...value } : s)));
  const move = (index: number, delta: number) => {
    const next = [...shots],
      [entry] = next.splice(index, 1);
    next.splice(index + delta, 0, entry);
    onChange(next);
  };
  const add = () => onChange([...shots, makeShot(target || null, preset)]);
  return (
    <div className="film-editor">
      <div className="film-left">
        <FilmPreview
          document={doc}
          cache={cache}
          aspect={aspect}
          seek={seek}
          onTime={setTime}
        />
        <FilmTimeline
          shots={shots}
          change={onChange}
          seek={(time) => setSeek((s) => ({ time, revision: s.revision + 1 }))}
          time={time}
        />
        <details className="film-recipes">
          <summary>{uiText("Plantillas de recorrido")}</summary>
          <p className="field-help">
            {uiText(
              "Elige estancias y orden. Cada plantilla crea planos que podrás ajustar. Se añaden a la secuencia actual.",
            )}
          </p>
          <div className="film-rooms">
            {ordered.map((id, i) => {
              const r = rooms.find((r) => r.id === id);
              return (
                r && (
                  <div key={id}>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={included.has(id)}
                        onChange={(e) =>
                          setIncluded((current) => {
                            const n = new Set(current);
                            if (e.target.checked) n.add(id);
                            else n.delete(id);
                            return n;
                          })
                        }
                      />
                      {r.name}
                    </label>
                    <button
                      disabled={!i}
                      aria-label={uiText("Subir {0}", [r.name])}
                      onClick={() =>
                        setOrdered((a) => {
                          const b = [...a];
                          [b[i - 1], b[i]] = [b[i], b[i - 1]];
                          return b;
                        })
                      }
                    >
                      ↑
                    </button>
                    <button
                      disabled={i === ordered.length - 1}
                      aria-label={uiText("Bajar {0}", [r.name])}
                      onClick={() =>
                        setOrdered((a) => {
                          const b = [...a];
                          [b[i + 1], b[i]] = [b[i], b[i + 1]];
                          return b;
                        })
                      }
                    >
                      ↓
                    </button>
                  </div>
                )
              );
            })}
          </div>
          <div className="recipe-grid">
            {filmRecipes.map((recipe) => (
              <button
                key={recipe.name}
                disabled={
                  shots.length +
                    recipe.presets.length * Math.max(1, included.size) >
                    60 ||
                  (!!rooms.length && !included.size)
                }
                onClick={() => {
                  const ids = rooms.length
                    ? ordered.filter((id) => included.has(id))
                    : [null];
                  onChange([
                    ...shots,
                    ...ids.flatMap((id) =>
                      recipe.presets.map((p) => ({
                        ...makeShot(
                          id,
                          p,
                          `${rooms.find((r) => r.id === id)?.name ?? "Escena"} · ${shotLabels[p]}`,
                        ),
                        duration: 3,
                        transition:
                          recipe.name === "Galería pausada"
                            ? ("fade" as const)
                            : ("dissolve" as const),
                      })),
                    ),
                  ]);
                }}
              >
                <strong>{recipe.name}</strong>
                <small>{recipe.description}</small>
              </button>
            ))}
          </div>
        </details>
        <p className="field-help">
          {uiText(
            "La previsualización usa las mismas cámaras y transiciones que el exportador. Revisa los planos interiores: una trayectoria automática puede atravesar un mueble.",
          )}
        </p>
      </div>
      <div className="film-right">
        <div className="film-add">
          <select
            aria-label={uiText("Destino del nuevo plano")}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">{uiText("Escena completa")}</option>
            {targets.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
          <select
            aria-label={uiText("Plantilla de plano")}
            value={preset}
            onChange={(e) => setPreset(e.target.value as Shot["preset"])}
          >
            {shotPresets
              .filter((p) => p !== "saved" && p !== "path")
              .map((p) => (
                <option key={p} value={p}>
                  {shotLabels[p]}
                </option>
              ))}
          </select>
          <button disabled={shots.length >= 60} onClick={add}>
            {uiText("+ Añadir plano")}
          </button>
          <button
            disabled={shots.length >= 60}
            onClick={() =>
              onChange([
                ...shots,
                { ...makeShot(null, "saved"), camera: structuredClone(camera) },
              ])
            }
          >
            {uiText("Capturar vista actual")}
          </button>
        </div>
        <ol className="shot-list">
          {shots.map((s, i) => (
            <li key={s.id} className={!s.enabled ? "shot-disabled" : ""}>
              <div className="shot-heading">
                <input
                  aria-label={uiText("Incluir plano {0}", [i + 1])}
                  type="checkbox"
                  checked={s.enabled}
                  onChange={(e) => edit(s.id, { enabled: e.target.checked })}
                />
                <input
                  aria-label={uiText("Nombre del plano {0}", [i + 1])}
                  key={s.name}
                  defaultValue={s.name}
                  maxLength={100}
                  onBlur={(e) => {
                    const name = e.target.value.trim() || "Plano";
                    if (name !== s.name) edit(s.id, { name });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                />
                <button
                  disabled={!i}
                  aria-label={uiText("Subir plano {0}", [i + 1])}
                  onClick={() => move(i, -1)}
                >
                  ↑
                </button>
                <button
                  disabled={i === shots.length - 1}
                  aria-label={uiText("Bajar plano {0}", [i + 1])}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button
                  aria-label={uiText("Eliminar plano {0}", [i + 1])}
                  onClick={() => onChange(shots.filter((x) => x.id !== s.id))}
                >
                  ×
                </button>
              </div>
              <div className="shot-fields">
                <label>
                  {uiText("Destino")}
                  <select
                    aria-label={uiText("Destino del plano {0}", [i + 1])}
                    value={s.targetId ?? ""}
                    onChange={(e) =>
                      edit(s.id, { targetId: e.target.value || null })
                    }
                  >
                    <option value="">{uiText("Escena completa")}</option>
                    {targets.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {uiText("Cámara")}
                  <select
                    aria-label={uiText("Cámara del plano {0}", [i + 1])}
                    value={s.preset}
                    onChange={(e) =>
                      edit(s.id, { preset: e.target.value as Shot["preset"] })
                    }
                  >
                    {shotPresets
                      .filter((p) => p !== "path" || !!s.path)
                      .map((p) => (
                        <option
                          key={p}
                          value={p}
                          disabled={p === "saved" && !s.camera}
                        >
                          {shotLabels[p]}
                        </option>
                      ))}
                  </select>
                </label>
                <NumberField
                  label={uiText("Duración del plano {0}", [i + 1])}
                  value={s.duration}
                  unit="s"
                  onChange={(duration) => {
                    if (duration < 1 || duration > 30)
                      throw Error(uiText("Entre 1 y 30 s por plano"));
                    edit(s.id, { duration });
                  }}
                />
                <label>
                  {uiText("Entrada")}
                  <select
                    aria-label={uiText("Transición del plano {0}", [i + 1])}
                    value={s.transition}
                    onChange={(e) =>
                      edit(s.id, {
                        transition: e.target.value as Shot["transition"],
                      })
                    }
                  >
                    <option value="cut">{uiText("Corte")}</option>
                    <option value="dissolve">
                      {uiText("Fundido cruzado")}
                    </option>
                    <option value="fade">{uiText("Fundido a oscuro")}</option>
                  </select>
                </label>
              </div>
              <ShotEvents
                doc={doc}
                shot={s}
                change={(events) => edit(s.id, { events })}
              />
              <details className="shot-adjust">
                <summary>{uiText("Cámara, arquitectura y movimiento")}</summary>
                <label>
                  {uiText("Paredes en el plano")}
                  <select
                    value={s.architecture ?? "stable"}
                    onChange={(e) =>
                      edit(s.id, {
                        architecture: e.target.value as Shot["architecture"],
                      })
                    }
                  >
                    <option value="stable">
                      {uiText("Vista abierta estable")}
                    </option>
                    <option value="closed">
                      {uiText("Arquitectura completa")}
                    </option>
                    <option value="dynamic">
                      {uiText("Ocultación según cámara")}
                    </option>
                  </select>
                </label>
                {["path", "walk"].includes(s.preset) && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={s.walkBob ?? false}
                      onChange={(e) =>
                        edit(s.id, { walkBob: e.target.checked })
                      }
                    />
                    {uiText("Balanceo muy suave")}
                  </label>
                )}
                <div className="triple">
                  <NumberField
                    label={uiText("Altura del plano {0}", [i + 1])}
                    value={s.height}
                    unit="m"
                    disabled={s.preset === "saved"}
                    onChange={(height) => {
                      if (height < 0.5 || height > 30)
                        throw Error(uiText("Entre 0,5 y 30 m"));
                      edit(s.id, { height });
                    }}
                  />
                  <NumberField
                    label={uiText("Ángulo del plano {0}", [i + 1])}
                    value={s.angle}
                    unit="°"
                    disabled={s.preset === "saved"}
                    onChange={(angle) => {
                      if (angle < -180 || angle > 180)
                        throw Error(uiText("Entre -180° y 180°"));
                      edit(s.id, { angle });
                    }}
                  />
                  <NumberField
                    label={uiText("Distancia del plano {0}", [i + 1])}
                    value={s.distance}
                    unit="×"
                    disabled={s.preset === "saved"}
                    onChange={(distance) => {
                      if (distance < 0.35 || distance > 3)
                        throw Error(uiText("Entre 0,35× y 3×"));
                      edit(s.id, { distance });
                    }}
                  />
                </div>
              </details>
            </li>
          ))}
        </ol>
        {commit && <AudioPanel doc={doc} cache={cache} commit={commit} />}
        <div className="film-summary">
          <span>
            {shots.filter((s) => s.enabled).length} {uiText("planos ·")}{" "}
            <strong>{filmDuration(shots).toFixed(1)} s</strong>
          </span>
          <button
            className="primary"
            disabled={
              !shots.some((s) => s.enabled) || filmDuration(shots) > 180
            }
            onClick={onExport}
          >
            {uiText("Exportar secuencia…")}
          </button>
        </div>
        {filmDuration(shots) > 180 && (
          <p role="alert">
            {uiText("Reduce la secuencia a 180 segundos para exportar.")}
          </p>
        )}
      </div>
    </div>
  );
}
