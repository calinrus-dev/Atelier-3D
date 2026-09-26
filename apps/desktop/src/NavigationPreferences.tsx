import { t as uiText } from "../../../packages/i18n";
import {
  defaultNavigation,
  type NavigationSettings,
} from "../../../packages/viewer-runtime/interaction";
import { WalkPreferences } from "../../../packages/viewer-runtime/WalkPreferences";

export function NavigationPreferences({
  value,
  onChange,
}: {
  value: NavigationSettings;
  onChange: (patch: Partial<NavigationSettings>) => void;
}) {
  return (
    <section className="navigation-settings">
      <h3>{uiText("Navegación y selección")}</h3>
      <div className="settings-fields">
        <label>
          {uiText("Dispositivo")}
          <select
            aria-label={uiText("Dispositivo de navegación")}
            value={value.device}
            onChange={(e) =>
              onChange({
                device: e.target.value as NavigationSettings["device"],
              })
            }
          >
            <option value="mouse">{uiText("Ratón · rueda para zoom")}</option>
            <option value="touchpad">
              {uiText("Touchpad · dos dedos para desplazar")}
            </option>
          </select>
        </label>
        <label>
          {uiText("Al seleccionar en el gestor")}
          <select
            aria-label={uiText("Al seleccionar en el gestor")}
            value={value.treeSelection}
            onChange={(e) =>
              onChange({
                treeSelection: e.target
                  .value as NavigationSettings["treeSelection"],
              })
            }
          >
            <option value="frame">
              {uiText("Encuadrar la estancia o pieza")}
            </option>
            <option value="keep">{uiText("Conservar la cámara")}</option>
            <option value="isolate">{uiText("Aislar y encuadrar")}</option>
          </select>
        </label>
        <label>
          {uiText("Sensibilidad")}
          <select
            aria-label={uiText("Sensibilidad de navegación")}
            value={value.sensitivity}
            onChange={(e) => onChange({ sensitivity: Number(e.target.value) })}
          >
            {[0.5, 0.75, 1, 1.5, 2].map((v) => (
              <option key={v} value={v}>
                {v === 1 ? uiText("Normal") : `${v}×`}
              </option>
            ))}
          </select>
        </label>
        <label>
          {uiText("Distancia de ajuste")}
          <select
            aria-label={uiText("Distancia de ajuste")}
            value={value.snapStep}
            onChange={(e) => onChange({ snapStep: Number(e.target.value) })}
          >
            {[0.01, 0.05, 0.1].map((v) => (
              <option key={v} value={v}>
                {v * 100} cm
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="settings-fields">
        <label>
          {uiText("Arrastre con botón derecho")}
          <select
            aria-label={uiText("Arrastre con botón derecho")}
            value={value.rightDrag}
            onChange={(e) =>
              onChange({
                rightDrag: e.target.value as NavigationSettings["rightDrag"],
              })
            }
          >
            <option value="orbit">{uiText("Girar vista")}</option>
            <option value="pan">{uiText("Desplazar vista")}</option>
            <option value="menu">{uiText("Solo menú contextual")}</option>
          </select>
        </label>
        <label>
          {uiText("Velocidad del zoom")}
          <select
            aria-label={uiText("Velocidad del zoom")}
            value={value.zoomSpeed}
            onChange={(e) => onChange({ zoomSpeed: Number(e.target.value) })}
          >
            {[0.5, 0.75, 1, 1.5, 2].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={value.smoothZoom}
          onChange={(e) => onChange({ smoothZoom: e.target.checked })}
        />
        {uiText("Zoom suave")}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={value.zoomToCursor}
          onChange={(e) => onChange({ zoomToCursor: e.target.checked })}
        />
        {uiText("Acercar hacia el cursor")}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={value.invertZoom}
          onChange={(e) => onChange({ invertZoom: e.target.checked })}
        />
        {uiText("Invertir dirección del zoom")}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={value.advancedAxes}
          onChange={(e) => onChange({ advancedAxes: e.target.checked })}
        />
        {uiText("Mostrar todos los ejes de transformación")}
      </label>
      <p className="field-help">
        {uiText(
          "Clic selecciona · Alt + arrastre o rueda pulsada gira la vista · Espacio + arrastre desplaza · pinch acerca. Los clics sobre muebles dentro del visor conservan la cámara.",
        )}
      </p>
      <button onClick={() => onChange(defaultNavigation)}>
        {uiText("Restablecer navegación")}
      </button>
      <h3>{uiText("Recorrido y XR")}</h3>
      <WalkPreferences value={value} onChange={onChange} />
    </section>
  );
}
