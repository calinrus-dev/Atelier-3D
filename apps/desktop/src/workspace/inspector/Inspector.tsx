import { t as uiText } from "../../../../../packages/i18n";
import type { EditorSession } from "../useEditorSession";
import type { NavigationState } from "../useNavigationState";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Selection } from "../useSelection";
import type { ComponentProps } from "react";
import { WalkInspector } from "./WalkInspector";
import { SceneSettings } from "./SceneSettings";
import { MultipleInspector } from "./MultipleInspector";
import { ObjectInspector } from "./ObjectInspector";

type Input = Pick<EditorSession, "state"> &
  Pick<NavigationState, "compare" | "viewMode"> &
  Pick<WorkspaceLayout, "inspectorOpen" | "rightWidth" | "setInspectorOpen"> &
  Pick<
    Selection,
    "multiple" | "sceneContext" | "selected" | "hiddenArchitecture"
  > &
  ComponentProps<typeof WalkInspector> &
  ComponentProps<typeof SceneSettings> &
  ComponentProps<typeof MultipleInspector> &
  ComponentProps<typeof ObjectInspector>;

export function Inspector(props: Input) {
  const {
    state,
    compare,
    viewMode,
    inspectorOpen,
    rightWidth,
    setInspectorOpen,
    multiple,
    sceneContext,
    selected,
    hiddenArchitecture,
  } = props;
  return (
    <aside
      key={state.selection.join(":")}
      inert={!!compare}
      className={`inspector contextual-inspector ${!inspectorOpen ? "inspector-hidden" : ""}`}
      style={{ width: rightWidth }}
    >
      <div className="panel-heading">
        <h2>
          {viewMode === "walk"
            ? uiText("Recorrido")
            : multiple
              ? uiText("Selección")
              : sceneContext
                ? uiText("Estancia")
                : selected?.surfaceRole ||
                    hiddenArchitecture.has(selected?.id ?? "")
                  ? uiText("Superficie")
                  : uiText("Mueble")}
        </h2>
        <span>
          {multiple
            ? uiText("{0} piezas", [state.selection.length])
            : selected
              ? ""
              : uiText("Escena")}
        </span>
        <button
          aria-label={uiText("Ocultar inspector")}
          title={uiText("Ocultar inspector")}
          onClick={() => setInspectorOpen(false)}
        >
          ×
        </button>
      </div>
      {viewMode === "walk" ? (
        <WalkInspector {...props} />
      ) : !multiple && sceneContext ? (
        <SceneSettings {...props} />
      ) : multiple ? (
        <MultipleInspector {...props} />
      ) : selected ? (
        <ObjectInspector {...props} />
      ) : (
        <section className="inspector-empty">
          <span className="outline-object">◇</span>
          <h3>{uiText("Selecciona una pieza")}</h3>
          <p>
            {uiText(
              "Pulsa sobre un objeto o búscalo en la jerarquía para editarlo.",
            )}
          </p>
          <p>
            {uiText(
              "Las opciones que definas aquí estarán disponibles en la presentación y en la publicación web.",
            )}
          </p>
        </section>
      )}
    </aside>
  );
}
