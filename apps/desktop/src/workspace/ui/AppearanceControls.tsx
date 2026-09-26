import { t as uiText } from "../../../../../packages/i18n";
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
        aria-label={uiText("Tema")}
        value={theme}
        onChange={(e) => setTheme(e.target.value)}
      >
        <option value="system">{uiText("Sistema")}</option>
        <option value="light">{uiText("Claro")}</option>
        <option value="dark">{uiText("Oscuro")}</option>
      </select>
      <div className="accent-settings">
        <strong>{uiText("Color de acento")}</strong>
        <div className="accent-swatches">
          {accents.map((a) => (
            <button
              key={a.name}
              aria-label={uiText("Acento {0}", [a.name])}
              title={a.name}
              aria-pressed={accent === a.color}
              style={{ background: a.color }}
              onClick={() => setAccent(a.color)}
            />
          ))}
        </div>
        <label>
          {uiText("Personalizado")}
          <input
            aria-label={uiText("Color de acento personalizado")}
            type="color"
            value={accent}
            onChange={(e) => setAccent(e.target.value)}
          />
        </label>
        <small>
          {uiText("El tono se adapta al tema para mantener el contraste.")}
        </small>
      </div>
      <label className="scale-setting">
        {uiText("Escala de interfaz")}
        <select
          aria-label={uiText("Escala de interfaz")}
          value={uiScale}
          onChange={(e) => setUiScale(e.target.value)}
        >
          <option value="auto">
            {uiText("Automática ·")} {autoScale}%
          </option>
          {["90", "100", "110", "125", "150", "175"].map((v) => (
            <option key={v} value={v}>
              {v}%
            </option>
          ))}
        </select>
        <small>
          {uiText(
            "Ajusta texto, controles y espacios. Windows conserva su escala de pantalla.",
          )}
        </small>
      </label>
    </>
  );
}
