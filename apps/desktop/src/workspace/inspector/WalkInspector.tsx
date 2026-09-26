import { t as uiText } from "../../../../../packages/i18n";
import { TourPanel } from "../../TourPanel";
import type { EditorSession } from "../useEditorSession";
import type { Film } from "../useFilm";
import type { NavigationState } from "../useNavigationState";

type Input = Pick<EditorSession, "built" | "doc" | "cameraRef" | "state"> &
  Pick<Film, "tourDraft" | "setTourDraft"> &
  Pick<NavigationState, "setViewMode">;

export function WalkInspector(props: Input) {
  const { built, doc, cameraRef, state, tourDraft, setTourDraft, setViewMode } =
    props;
  if (!doc) return null;
  return (
    <section className="walk-inspector">
      <h3>{uiText("Recorrer la estancia")}</h3>
      <p>{uiText("Arrastra para mirar y usa el teclado para caminar.")}</p>
      <dl>
        <dt>{uiText("W A S D / flechas")}</dt>
        <dd>{uiText("Avanzar y desplazarse")}</dd>
        <dt>{uiText("Mayús")}</dt>
        <dd>{uiText("Caminar más rápido")}</dd>
        <dt>{uiText("V / Esc")}</dt>
        <dd>{uiText("Volver a editar")}</dd>
      </dl>
      <p className="field-help">
        {uiText("Ajusta la altura de los ojos en los controles de la vista.")}
      </p>
      <TourPanel
        built={built}
        views={doc.views}
        draft={tourDraft}
        onDraft={setTourDraft}
        getCamera={() => cameraRef.current ?? doc.camera}
        commit={state.commit}
      />
      <button className="primary" onClick={() => setViewMode("scene")}>
        {uiText("Volver a editar")}
      </button>
    </section>
  );
}
