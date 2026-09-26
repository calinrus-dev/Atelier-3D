import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { PrecisionPanel } from "../../PrecisionPanel";
import { useEditor } from "../../store";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { NavigationState } from "../useNavigationState";
import type { Selection } from "../useSelection";
import type { Feedback } from "../useFeedback";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "doc" | "built" | "state"> &
  Pick<
    NavigationState,
    "measurementUnit" | "setMeasurementUnit" | "measuring" | "setMeasuring"
  > &
  Pick<Selection, "selected"> &
  Pick<Feedback, "setNotice">;

export function PrecisionDialog(props: Input) {
  const {
    dialog,
    setDialog,
    doc,
    built,
    state,
    measurementUnit,
    setMeasurementUnit,
    measuring,
    setMeasuring,
    selected,
    setNotice,
  } = props;
  return (
    <DialogBox
      title={uiText("Medir y seccionar")}
      description={uiText(
        "Cotas y cortes del proyecto, conservados al guardar.",
      )}
      open={dialog === "precision"}
      onClose={() => setDialog(null)}
    >
      {doc && (
        <PrecisionPanel
          unit={measurementUnit}
          setUnit={setMeasurementUnit}
          built={built}
          selected={selected?.id ?? null}
          doc={doc}
          commit={state.commit}
          measuring={measuring}
          setMeasuring={(v) => {
            setMeasuring(v);
            useEditor.setState({ tool: "select" });
            if (v) {
              setDialog(null);
              setNotice(
                uiText(
                  "Marca dos puntos sobre la geometría. Esc termina la medición.",
                ),
              );
            }
          }}
        />
      )}
    </DialogBox>
  );
}
