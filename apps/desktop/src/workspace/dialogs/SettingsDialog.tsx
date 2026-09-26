import { t as uiText } from "../../../../../packages/i18n";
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
import { useState, type ComponentProps } from "react";
import { AppearanceControls } from "../ui/AppearanceControls";
import { GraphicsPreferences } from "../../GraphicsPreferences";
import { LanguagePreferences } from "../../LanguagePreferences";
import type { ProjectCommands } from "../useProjectCommands";
import { useVideoJob } from "../../useVideoExport";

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
  | "applyLayout"
  | "saveLayout"
> &
  Pick<
    NavigationState,
    "navigationSettings" | "changeNavigation" | "snap" | "setSnap"
  > &
  Pick<Appearance, "sounds" | "setSounds"> &
  Pick<EditorSession, "page" | "doc"> &
  Pick<ProjectCommands, "save"> &
  ComponentProps<typeof AppearanceControls>;

export function SettingsDialog(props: Input) {
  const [hasSavedLayout, setHasSavedLayout] = useState(
    () => !!localStorage.getItem("atelier-layout-custom"),
  );
  const videoActive = useVideoJob((s) => s.active);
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
      title={uiText("Configuración")}
      description={uiText(
        "Preferencias de esta aplicación y catálogos reutilizables.",
      )}
      open={dialog === "settings"}
      onClose={() => setDialog(null)}
    >
      <LanguagePreferences
        disabled={videoActive}
        beforeApply={async () => {
          if (props.doc) {
            await props.save();
            sessionStorage.setItem("atelier-reopen", props.doc.id);
          }
        }}
      />
      <section className="appearance-settings">
        <h3>{uiText("Apariencia")}</h3>
        {<AppearanceControls {...props} />}
      </section>
      <details>
        <summary>{uiText("Licencia")}</summary>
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
        {uiText("Sonidos de edición, pasos y exportación")}
      </label>
      <AudioPreferences disabled={!sounds} />
      <GraphicsPreferences />
      <CreatorCredit />
      <LegalNotices />
      {page === "editor" && (
        <section className="layout-settings">
          <h3>{uiText("Área de trabajo")}</h3>
          <div className="row">
            <button onClick={() => props.applyLayout("editing")}>
              {uiText("Edición")}
            </button>
            <button onClick={() => props.applyLayout("materials")}>
              {uiText("Materiales y catálogo")}
            </button>
            <button onClick={() => props.applyLayout("presentation")}>
              {uiText("Presentación")}
            </button>
            <button
              onClick={() => {
                props.saveLayout();
                setHasSavedLayout(true);
              }}
            >
              {uiText("Guardar mi distribución")}
            </button>
            <button
              disabled={!hasSavedLayout}
              onClick={() => props.applyLayout("custom")}
            >
              {uiText("Mi distribución")}
            </button>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => setShowGrid(e.target.checked)}
            />
            {uiText("Mostrar cuadrícula del suelo")}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={snap}
              onChange={(e) => setSnap(e.target.checked)}
            />
            {uiText("Ajustar movimientos a la distancia elegida")}
          </label>
          <p className="muted">
            {uiText(
              "Límites y colisiones activos: las piezas deben caber en la estancia.",
            )}
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={focus}
              onChange={(e) => setFocus(e.target.checked)}
            />
            {uiText("Concentración · ocultar paneles")}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={inspectorOpen}
              onChange={(e) => setInspectorOpen(e.target.checked)}
            />
            {uiText("Mostrar inspector")}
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
            {uiText("Restablecer distribución")}
          </button>
        </section>
      )}
      <div className="row">
        <button onClick={() => setDialog("catalog-manager")}>
          {uiText("Gestionar catálogos")}
        </button>
        <button onClick={() => setDialog("outputs")}>
          {uiText("Ver todas las exportaciones")}
        </button>
        <button onClick={() => setDialog("recovery")}>
          {uiText("Recuperar proyectos…")}
        </button>
        <button onClick={() => setDialog("shortcuts")}>
          {uiText("Atajos y navegación")}
        </button>
      </div>
    </DialogBox>
  );
}
