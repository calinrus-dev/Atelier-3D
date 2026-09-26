import type { Project } from "../../../packages/document";
import type { FilmEvent, Shot } from "../../../packages/document/film";
import { NumberField } from "./Fields";

export function ShotEvents({
  doc,
  shot,
  change,
}: {
  doc: Project;
  shot: Shot;
  change: (events: FilmEvent[]) => void;
}) {
  const events = shot.events ?? [],
    behaviors = doc.nodes.filter((n) => n.behavior?.enabled);
  const update = (id: string, event: FilmEvent) =>
    change(events.map((e) => (e.id === id ? event : e)));
  const base = () => ({ id: crypto.randomUUID(), at: 0 });
  return (
    <details className="shot-events">
      <summary>
        Eventos <small>{events.length}</small>
      </summary>
      <div className="inspector-actions">
        <button
          disabled={!doc.options.length || events.length >= 64}
          onClick={() => {
            const o = doc.options[0];
            change([
              ...events,
              {
                ...base(),
                kind: "variant",
                optionId: o.id,
                valueId: o.initial,
              },
            ]);
          }}
        >
          + Variante
        </button>
        <button
          disabled={!doc.lights?.length || events.length >= 64}
          onClick={() =>
            change([
              ...events,
              {
                ...base(),
                kind: "light",
                lightId: doc.lights![0].id,
                enabled: true,
                intensity: 1,
              },
            ])
          }
        >
          + Luz
        </button>
        <button
          disabled={!behaviors.length || events.length >= 64}
          onClick={() =>
            change([
              ...events,
              {
                ...base(),
                kind: "behavior",
                nodeId: behaviors[0].id,
                active: true,
                duration: 0.45,
              },
            ])
          }
        >
          + Interacción
        </button>
      </div>
      {events.map((event, i) => (
        <div className="film-event" key={event.id}>
          <NumberField
            label={`Momento del evento ${i + 1}`}
            unit="s"
            min={0}
            max={shot.duration}
            value={event.at}
            onChange={(at) => update(event.id, { ...event, at })}
          />
          {event.kind === "variant" && (
            <>
              <label>
                Opción
                <select
                  value={event.optionId}
                  onChange={(e) => {
                    const o = doc.options.find((o) => o.id === e.target.value)!;
                    update(event.id, {
                      ...event,
                      optionId: o.id,
                      valueId: o.initial,
                    });
                  }}
                >
                  {doc.options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Valor
                <select
                  value={event.valueId}
                  onChange={(e) =>
                    update(event.id, { ...event, valueId: e.target.value })
                  }
                >
                  {doc.options
                    .find((o) => o.id === event.optionId)
                    ?.values.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          {event.kind === "light" && (
            <>
              <label>
                Luz
                <select
                  value={event.lightId}
                  onChange={(e) =>
                    update(event.id, { ...event, lightId: e.target.value })
                  }
                >
                  {doc.lights?.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={event.enabled}
                  onChange={(e) =>
                    update(event.id, { ...event, enabled: e.target.checked })
                  }
                />
                Encendida
              </label>
              <NumberField
                label="Potencia relativa"
                min={0}
                max={5}
                value={event.intensity ?? 1}
                onChange={(intensity) =>
                  update(event.id, { ...event, intensity })
                }
              />
            </>
          )}
          {event.kind === "behavior" && (
            <>
              <label>
                Elemento
                <select
                  value={event.nodeId}
                  onChange={(e) =>
                    update(event.id, { ...event, nodeId: e.target.value })
                  }
                >
                  {behaviors.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={event.active}
                  onChange={(e) =>
                    update(event.id, { ...event, active: e.target.checked })
                  }
                />
                Activado
              </label>
              <NumberField
                label="Transición"
                unit="s"
                min={0}
                max={10}
                value={event.duration ?? 0.45}
                onChange={(duration) =>
                  update(event.id, { ...event, duration })
                }
              />
            </>
          )}
          <button
            aria-label={`Eliminar evento ${i + 1}`}
            onClick={() => change(events.filter((e) => e.id !== event.id))}
          >
            Eliminar
          </button>
        </div>
      ))}
      {!!events.length && (
        <small>
          Los tiempos son relativos al comienzo de este plano. El estado
          continúa en los siguientes planos.
        </small>
      )}
    </details>
  );
}
