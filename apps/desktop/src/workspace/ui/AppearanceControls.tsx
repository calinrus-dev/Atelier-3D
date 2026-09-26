import { accents } from "../../../../../packages/ui/appearance";
import type { Appearance } from "../useAppearance";

type Input = Pick<
  Appearance,
  | "theme"
  | "setTheme"
  | "accent"
  | "setAccent"
  | "uiScale"
  | "setUiScale"
  | "autoScale"
>;

export function AppearanceControls(props: Input) {
  const { theme, setTheme, accent, setAccent, uiScale, setUiScale, autoScale } =
    props;
  return (
    <>
      <select
        aria-label="Tema"
        value={theme}
        onChange={(e) => setTheme(e.target.value)}
      >
        <option value="system">Sistema</option>
        <option value="light">Claro</option>
        <option value="dark">Oscuro</option>
      </select>
      <div className="accent-settings">
        <strong>Color de acento</strong>
        <div className="accent-swatches">
          {accents.map((a) => (
            <button
              key={a.name}
              aria-label={`Acento ${a.name}`}
              title={a.name}
              aria-pressed={accent === a.color}
              style={{ background: a.color }}
              onClick={() => setAccent(a.color)}
            />
          ))}
        </div>
        <label>
          Personalizado
          <input
            aria-label="Color de acento personalizado"
            type="color"
            value={accent}
            onChange={(e) => setAccent(e.target.value)}
          />
        </label>
        <small>El tono se adapta al tema para mantener el contraste.</small>
      </div>
      <label className="scale-setting">
        Escala de interfaz
        <select
          aria-label="Escala de interfaz"
          value={uiScale}
          onChange={(e) => setUiScale(e.target.value)}
        >
          <option value="auto">Automática · {autoScale}%</option>
          {["90", "100", "110", "125", "150", "175"].map((v) => (
            <option key={v} value={v}>
              {v}%
            </option>
          ))}
        </select>
        <small>
          Ajusta texto, controles y espacios. Windows conserva su escala de
          pantalla.
        </small>
      </label>
    </>
  );
}
