import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import { playSound } from "../../../packages/ui/sound";
export function AudioPreferences({ disabled }: { disabled: boolean }) {
  const [v, setV] = useState(() => {
    const n = Number(localStorage.getItem("atelier-volume") ?? ".7");
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.7;
  });
  return (
    <div className="row">
      <label>
        {uiText("Volumen de la aplicación ·")} {Math.round(v * 100)}%
        <input
          aria-label={uiText("Volumen de la aplicación")}
          type="range"
          min="0"
          max="1"
          step=".05"
          value={v}
          disabled={disabled}
          onChange={(e) => {
            const value = Number(e.target.value);
            setV(value);
            localStorage.setItem("atelier-volume", String(value));
          }}
        />
      </label>
      <button disabled={disabled} onClick={() => playSound("complete")}>
        {uiText("Probar sonido")}
      </button>
    </div>
  );
}
