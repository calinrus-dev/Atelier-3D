import {
  captureScenario,
  scenarioDocument,
} from "../../../../packages/document/scenarios";
import { useMemo } from "react";
import type { EditorSession } from "./useEditorSession";
import type { NavigationState } from "./useNavigationState";

type Input = Pick<EditorSession, "doc" | "state" | "cameraRef"> &
  Pick<NavigationState, "compare">;

export function useScenarios(props: Input) {
  const { doc, state, cameraRef, compare } = props;
  const snapshot = () => {
    if (!doc) return;
    state.commit((d) => {
      d.snapshots.push(
        captureScenario(
          { ...d, camera: cameraRef.current ?? d.camera },
          `Propuesta ${String.fromCharCode(65 + d.snapshots.length)}`,
        ),
      );
    });
  };
  const compareDoc =
    compare && doc ? doc.snapshots.find((s) => s.id === compare) : undefined;
  const displayed = useMemo(
    () => (compareDoc && doc ? scenarioDocument(doc, compareDoc) : doc),
    [doc, compareDoc],
  );
  return { snapshot, compareDoc, displayed };
}
export type Scenarios = ReturnType<typeof useScenarios>;
