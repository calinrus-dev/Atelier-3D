import { t as uiText } from "../i18n";
import { useEffect, useState } from "react";
import { defaultGamepad, type GamepadSettings } from "./gamepad";
export function GamepadPreferences({
  value,
  onChange,
}: {
  value: GamepadSettings;
  onChange: (v: GamepadSettings) => void;
}) {
  const [status, setStatus] = useState(
    "Pulsa un botón del mando para detectarlo.",
  );
  useEffect(() => {
    const inspect = () => {
      try {
        const pad = Array.from(navigator.getGamepads?.() ?? []).find(
          (p) => p?.connected && p.mapping !== "xr-standard",
        );
        setStatus(
          pad
            ? `${pad.id} · ${pad.mapping === "standard" ? "Controles estándar" : "Configura ejes y botones"}`
            : "Pulsa un botón del mando para detectarlo.",
        );
      } catch {
        setStatus("El navegador no permite acceder al mando.");
      }
    };
    inspect();
    const timer = setInterval(inspect, 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <details className="gamepad-preferences">
      <summary>{uiText("Mando")}</summary>
      <p role="status">{status}</p>
      <label className="check">
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
        />
        {uiText("Activar en recorridos")}
      </label>
      <p className="field-help">
        {uiText(
          "Palanca izquierda: caminar. Derecha: mirar. A: seleccionar o activar. X: cambiar variante. B: cerrar. Cruceta: opciones y variantes. LB/RB: vistas guardadas. LT: lento; RT: rápido. Menú: pausar.",
        )}
      </p>
      <label>
        {uiText("Zona muerta")}{" "}
        <input
          aria-label={uiText("Zona muerta del mando")}
          type="range"
          min=".05"
          max=".4"
          step=".01"
          value={value.deadzone}
          onChange={(e) =>
            onChange({ ...value, deadzone: Number(e.target.value) })
          }
        />
        {Math.round(value.deadzone * 100)}%
      </label>
      <label>
        {uiText("Sensibilidad del mando")}{" "}
        <input
          type="range"
          min=".25"
          max="3"
          step=".25"
          value={value.sensitivity}
          onChange={(e) =>
            onChange({ ...value, sensitivity: Number(e.target.value) })
          }
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={value.invertY}
          onChange={(e) => onChange({ ...value, invertY: e.target.checked })}
        />
        {uiText("Invertir mirada vertical")}
      </label>
      <details>
        <summary>{uiText("Asignación de ejes y botones")}</summary>
        <div className="double">
          {(
            [
              ["moveX", uiText("Caminar horizontal")],
              ["moveY", uiText("Caminar vertical")],
              ["lookX", uiText("Mirar horizontal")],
              ["lookY", uiText("Mirar vertical")],
              ["interact", uiText("Interacción")],
              ["variant", uiText("Variante")],
              ["cancel", uiText("Cerrar selección")],
              ["pause", uiText("Pausa")],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                min={0}
                max={31}
                value={value[key]}
                onChange={(e) => {
                  const n = e.target.valueAsNumber;
                  if (Number.isInteger(n) && n >= 0 && n <= 31)
                    onChange({ ...value, [key]: n });
                }}
              />
            </label>
          ))}
        </div>
        <small>
          {uiText(
            "Los índices empiezan en 0. Los mandos estándar se asignan automáticamente.",
          )}
        </small>
        <button onClick={() => onChange({ ...defaultGamepad })}>
          {uiText("Restablecer mando")}
        </button>
      </details>
    </details>
  );
}
