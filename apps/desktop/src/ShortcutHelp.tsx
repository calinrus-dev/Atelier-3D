import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import {
  bindingError,
  commands,
  defaultBindings,
  keyChord,
  saveBindings,
  shortcutLabel,
  useShortcuts,
  type CommandId,
} from "../../../packages/viewer-runtime/shortcuts";
export function ShortcutHelp() {
  const bindings = useShortcuts();
  const [query, setQuery] = useState(""),
    [editing, setEditing] = useState<CommandId | null>(null),
    [error, setError] = useState("");
  return (
    <div className="shortcut-help">
      <div className="help-summary">
        <strong>{uiText("Ratón")}</strong>
        <p>
          {uiText(
            "Rueda: acercar / alejar. Arrastrar con botón derecho o rueda pulsada: girar. Mayús + arrastre derecho o rueda pulsada: desplazar. Un clic derecho sin arrastrar abre el menú. Alt + arrastre y Espacio + arrastre siguen disponibles.",
          )}
        </p>
        <strong>{uiText("Recorrer")}</strong>
        <p>
          {uiText(
            "WASD / flechas: caminar. Arrastrar con botón izquierdo o derecho: mirar. En navegador, «Mirada libre» captura el ratón y Esc lo libera. En escritorio, mantén un botón para mirar. Mayús acelera. En XR, elige teletransporte o desplazamiento continuo en los ajustes de recorrido.",
          )}
        </p>
      </div>
      <label>
        {uiText("Buscar acción")}
        <input
          autoFocus
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={uiText("Guardar, cámara, biblioteca…")}
        />
      </label>
      <p className="field-help">
        {uiText(
          "Pulsa un atajo para cambiarlo. Esc cancela la captura. Los cambios se guardan en este equipo; los campos de texto conservan sus controles.",
        )}
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="shortcut-list">
        {commands
          .filter(([, label, group]) =>
            `${label} ${group}`
              .toLocaleLowerCase()
              .includes(query.toLocaleLowerCase()),
          )
          .map(([id, label, group]) => (
            <div className="shortcut-row" key={id}>
              <span>
                <strong>{label}</strong>
                <small>{group}</small>
              </span>
              <button
                aria-label={uiText("Cambiar atajo: {0}", [label])}
                aria-pressed={editing === id}
                onBlur={() => setEditing(null)}
                onClick={() => {
                  setEditing(id);
                  setError("");
                }}
                onKeyDown={(e) => {
                  if (editing !== id) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.key === "Escape") {
                    setEditing(null);
                    setError("");
                    return;
                  }
                  const chord = keyChord(e);
                  if (!chord) return;
                  const problem = bindingError(id, chord, bindings);
                  if (problem) {
                    setError(problem);
                    return;
                  }
                  saveBindings({ ...bindings, [id]: chord });
                  setEditing(null);
                  setError("");
                }}
              >
                {editing === id ? (
                  uiText("Pulsa la combinación…")
                ) : (
                  <kbd>{shortcutLabel(bindings[id])}</kbd>
                )}
              </button>
            </div>
          ))}
      </div>
      <details>
        <summary>{uiText("Controles fijos y precisión")}</summary>
        <p>
          {uiText(
            "Flechas: desplazar cámara; Mayús + flechas: girar. Alt + flechas mueve la pieza 10 cm, o 1 cm con Mayús. Alt + RePág / AvPág cambia su altura. [ / ] gira la pieza 15°, o 90° con Mayús. Esc cancela. Durante la colocación, R gira 90°.",
          )}
        </p>
      </details>
      <button
        onClick={() => {
          saveBindings({ ...defaultBindings });
          setEditing(null);
          setError("");
        }}
      >
        {uiText("Restablecer todos los atajos")}
      </button>
    </div>
  );
}
