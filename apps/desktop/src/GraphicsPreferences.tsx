import { t as uiText } from "../../../packages/i18n";
import {
  measureRendering,
  setGraphicsProfile,
  useGraphics,
  type GraphicsProfile,
} from "../../../packages/viewer-runtime/performance";
export function GraphicsPreferences() {
  const { profile, metrics: m } = useGraphics();
  const ms = (n: number | null | undefined) =>
    n == null ? "No disponible" : `${n.toFixed(2)} ms`;
  return (
    <details className="graphics-preferences">
      <summary>{uiText("Gráficos y rendimiento")}</summary>
      <label>
        {uiText("Calidad del visor")}
        <select
          value={profile}
          onChange={(e) =>
            setGraphicsProfile(e.target.value as GraphicsProfile)
          }
        >
          <option value="auto">{uiText("Automática")}</option>
          <option value="economy">{uiText("Ahorro")}</option>
          <option value="balanced">{uiText("Equilibrada")}</option>
          <option value="quality">{uiText("Alta")}</option>
        </select>
      </label>
      <p className="muted">
        {uiText(
          "La calidad del visor regula la resolución de pantalla. Las fotos y vídeos conservan la resolución de exportación elegida.",
        )}
      </p>
      <button disabled={!m || m.measuring} onClick={measureRendering}>
        {m?.measuring
          ? uiText("Midiendo durante 10 segundos…")
          : uiText("Medir escena durante 10 segundos")}
      </button>
      {m && (
        <dl className="graphics-metrics">
          <dt>{uiText("Render CPU · mediana / p95")}</dt>
          <dd>
            {ms(m.cpu50)} / {ms(m.cpu95)}
          </dd>
          <dt>{uiText("Render GPU · p95")}</dt>
          <dd>{ms(m.gpu95)}</dd>
          <dt>{uiText("Intervalo entre frames activos · p95")}</dt>
          <dd>{ms(m.frame95)}</dd>
          <dt>{uiText("Construcción de escena")}</dt>
          <dd>{ms(m.buildMs)}</dd>
          <dt>{uiText("Dibujo")}</dt>
          <dd>
            {m.calls} {uiText("llamadas ·")} {m.triangles.toLocaleString()}{" "}
            {uiText("triángulos")}
          </dd>
          <dt>{uiText("Recursos residentes")}</dt>
          <dd>
            {m.geometries} {uiText("geometrías ·")} {m.textures}{" "}
            {uiText("texturas")}
          </dd>
          <dt>{uiText("Memoria JavaScript")}</dt>
          <dd>
            {m.heapMB == null
              ? uiText("No disponible")
              : uiText("{0} MB", [m.heapMB.toFixed(1)])}
          </dd>
          <dt>{uiText("Resolución / muestras")}</dt>
          <dd>
            {m.dpr.toFixed(2)}
            {uiText("× /")} {m.samples}
          </dd>
        </dl>
      )}
      <small>
        {uiText(
          "Valores medidos en el visor activo. La memoria JavaScript no incluye toda la memoria de GPU. Algunos controladores no permiten medir el tiempo GPU.",
        )}
      </small>
    </details>
  );
}
