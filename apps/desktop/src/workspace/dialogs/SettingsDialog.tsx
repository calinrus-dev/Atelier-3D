import { DialogBox } from "../../EditorChrome";
import { LicensePanel } from "../../LicenseGate";
import { NavigationPreferences } from "../../NavigationPreferences";
import { AudioPreferences } from "../../AudioPreferences";
import { CreatorCredit } from "../../CreatorCredit";
import { LegalNotices } from "../../LegalNotices";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { NavigationState } from "../useNavigationState";
import type { Appearance } from "../useAppearance";
import type { EditorSession } from "../useEditorSession";
import type { ComponentProps } from "react";
import { AppearanceControls } from "../ui/AppearanceControls";

type Input = Pick<
  WorkspaceLayout,
  | "dialog"
  | "setDialog"
  | "showGrid"
  | "setShowGrid"
  | "focus"
  | "setFocus"
  | "inspectorOpen"
  | "setInspectorOpen"
  | "setLeftWidth"
  | "setRightWidth"
  | "setDrawer"
> &
  Pick<
    NavigationState,
    "navigationSettings" | "changeNavigation" | "snap" | "setSnap"
  > &
  Pick<Appearance, "sounds" | "setSounds"> &
  Pick<EditorSession, "page"> &
  ComponentProps<typeof AppearanceControls>;

export function SettingsDialog(props: Input) {
  const {
    dialog,
    setDialog,
    showGrid,
    setShowGrid,
    focus,
    setFocus,
    inspectorOpen,
    setInspectorOpen,
    setLeftWidth,
    setRightWidth,
    setDrawer,
    navigationSettings,
    changeNavigation,
    snap,
    setSnap,
    sounds,
    setSounds,
    page,
  } = props;
  return (
    <DialogBox
      title="Configuración"
      description="Preferencias de esta aplicación y catálogos reutilizables."
      open={dialog === "settings"}
      onClose={() => setDialog(null)}
    >
      <section className="appearance-settings">
        <h3>Apariencia</h3>
        {<AppearanceControls {...props} />}
      </section>
      <details>
        <summary>Licencia</summary>
        <LicensePanel />
      </details>
      <NavigationPreferences
        value={navigationSettings}
        onChange={changeNavigation}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={sounds}
          onChange={(e) => {
            setSounds(e.target.checked);
            localStorage.setItem("atelier-sounds", String(e.target.checked));
          }}
        />
        Sonidos de edición, pasos y exportación
      </label>
      <AudioPreferences disabled={!sounds} />
      <CreatorCredit />
      <LegalNotices />
      {page === "editor" && (
        <section className="layout-settings">
          <h3>Área de trabajo</h3>
          <label className="check">
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => setShowGrid(e.target.checked)}
            />
            Mostrar cuadrícula del suelo
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={snap}
              onChange={(e) => setSnap(e.target.checked)}
            />
            Ajustar movimientos a la distancia elegida
          </label>
          <p className="muted">
            Límites y colisiones activos: las piezas deben caber en la estancia.
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={focus}
              onChange={(e) => setFocus(e.target.checked)}
            />
            Concentración · ocultar paneles
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={inspectorOpen}
              onChange={(e) => setInspectorOpen(e.target.checked)}
            />
            Mostrar inspector
          </label>
          <button
            onClick={() => {
              setLeftWidth(190);
              setRightWidth(240);
              setDrawer(false);
              setInspectorOpen(true);
              setFocus(false);
            }}
          >
            Restablecer distribución
          </button>
        </section>
      )}
      <div className="row">
        <button onClick={() => setDialog("catalog-manager")}>
          Gestionar catálogos
        </button>
        <button onClick={() => setDialog("outputs")}>
          Ver todas las exportaciones
        </button>
        <button onClick={() => setDialog("recovery")}>
          Recuperar proyectos…
        </button>
        <button onClick={() => setDialog("shortcuts")}>
          Atajos y navegación
        </button>
      </div>
    </DialogBox>
  );
}
