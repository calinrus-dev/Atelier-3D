import { GamepadPreferences } from "./GamepadPreferences";
import type { NavigationSettings } from "./interaction";
export function WalkPreferences({
  value,
  onChange,
}: {
  value: NavigationSettings;
  onChange: (patch: Partial<NavigationSettings>) => void;
}) {
  return (
    <div className="settings-fields">
      <label>
        Sonido de la escena · {Math.round(value.spatialVolume * 100)}%
        <input
          aria-label="Volumen del sonido espacial"
          type="range"
          min="0"
          max="1"
          step=".05"
          value={value.spatialVolume}
          onChange={(e) => onChange({ spatialVolume: Number(e.target.value) })}
        />
      </label>
      <GamepadPreferences
        value={value.gamepad}
        onChange={(gamepad) => onChange({ gamepad })}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={value.organicWalk}
          onChange={(e) => onChange({ organicWalk: e.target.checked })}
        />
        Balanceo suave al caminar en pantalla
      </label>
      <label>
        Velocidad al caminar
        <select
          aria-label="Velocidad al caminar"
          value={value.walkSpeed}
          onChange={(e) => onChange({ walkSpeed: Number(e.target.value) })}
        >
          {[0.7, 1, 1.3, 1.8].map((n) => (
            <option value={n} key={n}>
              {n} m/s
            </option>
          ))}
        </select>
      </label>
      <label>
        Movimiento XR
        <select
          aria-label="Movimiento XR"
          value={value.xrMove}
          onChange={(e) =>
            onChange({ xrMove: e.target.value as NavigationSettings["xrMove"] })
          }
        >
          <option value="teleport">Teletransporte</option>
          <option value="continuous">Continuo</option>
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={value.xrVignette}
          onChange={(e) => onChange({ xrVignette: e.target.checked })}
        />
        Reducir visión periférica al desplazarse en XR
      </label>
      <label>
        Giro XR
        <select
          aria-label="Giro XR"
          value={value.xrTurn}
          onChange={(e) =>
            onChange({ xrTurn: e.target.value as NavigationSettings["xrTurn"] })
          }
        >
          <option value="snap">Por pasos</option>
          <option value="smooth">Continuo</option>
        </select>
      </label>
      <label>
        Ángulo de giro
        <select
          aria-label="Ángulo de giro XR"
          disabled={value.xrTurn !== "snap"}
          value={value.xrAngle}
          onChange={(e) => onChange({ xrAngle: Number(e.target.value) })}
        >
          {[15, 30, 45].map((n) => (
            <option key={n} value={n}>
              {n}°
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
