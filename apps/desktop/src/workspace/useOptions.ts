import { t as uiText } from "../../../../packages/i18n";
import { useState } from "react";
import { descendants } from "../../../../packages/document";
import { Box3, Vector3, Matrix4 } from "three";
import type { Selection } from "./useSelection";
import type { EditorSession } from "./useEditorSession";
import type { Feedback } from "./useFeedback";
import type { WorkspaceLayout } from "./useWorkspaceLayout";
import type { NavigationState } from "./useNavigationState";

type Input = Pick<Selection, "selected"> &
  Pick<EditorSession, "doc" | "built" | "state"> &
  Pick<Feedback, "setError"> &
  Pick<WorkspaceLayout, "setDialog"> &
  Pick<NavigationState, "slot">;

export function useOptions(props: Input) {
  const { selected, doc, built, state, setError, setDialog, slot } = props;
  const [optionName, setOptionName] = useState("Acabado");
  const [optionType, setOptionType] = useState<
    "color" | "material" | "visibility" | "model"
  >("color");
  const [alternativeId, setAlternativeId] = useState("");
  const [optionColors, setOptionColors] = useState([
    "#c5b9a6",
    "#67735a",
    "#a46548",
  ]);
  const [optionLabels, setOptionLabels] = useState([
    "Lino",
    "Oliva",
    "Arcilla",
  ]);
  const optionCreate = () => {
    if (!selected) return;
    if (optionType === "model") {
      const alternate = doc?.nodes.find((n) => n.id === alternativeId);
      const originalObject = built?.map.get(selected.id);
      const alternateObject = built?.map.get(alternativeId);
      if (!doc || !alternate || !originalObject || !alternateObject) {
        setError(
          uiText(
            "Elige un modelo alternativo de la escena. Puedes insertarlo antes desde la biblioteca.",
          ),
        );
        return;
      }
      if (
        descendants(doc.nodes, selected.id).has(alternativeId) ||
        descendants(doc.nodes, alternativeId).has(selected.id)
      ) {
        setError(
          uiText(
            "Los modelos alternativos deben ser subárboles independientes.",
          ),
        );
        return;
      }
      const boxA = new Box3().setFromObject(originalObject),
        boxB = new Box3().setFromObject(alternateObject);
      const anchorA = boxA.getCenter(new Vector3());
      anchorA.y = boxA.min.y;
      const anchorB = boxB.getCenter(new Vector3());
      anchorB.y = boxB.min.y;
      const delta = anchorA.sub(anchorB);
      const world = new Matrix4()
        .makeTranslation(delta.x, delta.y, delta.z)
        .multiply(alternateObject.matrixWorld);
      const local = alternateObject.parent
        ? alternateObject.parent.matrixWorld.clone().invert().multiply(world)
        : world;
      state.commit((d) => {
        d.nodes.find((n) => n.id === alternate.id)!.matrix = local.toArray();
        d.nodes.find((n) => n.id === alternate.id)!.visible = false;
        const id = crypto.randomUUID();
        d.options.push({
          id,
          label: optionName,
          nodeId: selected.id,
          slot: 0,
          kind: "model",
          published: true,
          initial: "original",
          values: [
            {
              id: "original",
              label: selected.name,
              showNodes: [selected.id],
              hideNodes: [alternate.id],
            },
            {
              id: "alternate",
              label: alternate.name,
              showNodes: [alternate.id],
              hideNodes: [selected.id],
            },
          ],
        });
        d.selections[id] = "original";
      });
      setDialog(null);
      return;
    }
    const values =
      optionType === "visibility"
        ? [
            { id: "visible", label: uiText("Mostrar"), visible: true },
            { id: "hidden", label: uiText("Ocultar"), visible: false },
          ]
        : optionColors.map((color, i) => ({
            id: `v${i}`,
            label: optionLabels[i] || `Acabado ${i + 1}`,
            color,
            ...(optionType === "material"
              ? { roughness: [0.85, 0.4, 0.18][i], metalness: [0, 0, 0.7][i] }
              : {}),
          }));
    state.commit((d) => {
      const id = crypto.randomUUID();
      d.options.push({
        id,
        label: optionName,
        nodeId: selected.id,
        slot,
        kind: optionType,
        values,
        initial: values[0].id,
        published: true,
      });
      d.selections[id] = values[0].id;
    });
    setDialog(null);
  };
  return {
    optionName,
    setOptionName,
    optionType,
    setOptionType,
    alternativeId,
    setAlternativeId,
    optionColors,
    setOptionColors,
    optionLabels,
    setOptionLabels,
    optionCreate,
  };
}
export type Options = ReturnType<typeof useOptions>;
