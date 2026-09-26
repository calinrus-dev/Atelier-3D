import { t as uiText } from "../../../../packages/i18n";
import { type SceneNode } from "../../../../packages/document";
import { useMemo } from "react";
import { createPlacementValidator } from "../../../../packages/scene-core/constraints";
import { transformLocked } from "../../../../packages/document/selection";
import { Matrix4, Vector3, Quaternion, Euler } from "three";
import { TransformSession } from "../../../../packages/scene-core/transform";
import { localDimensions, hasShear } from "../../../../packages/scene-core";
import type { EditorSession } from "./useEditorSession";
import type { PlacementDraft } from "./usePlacementDraft";
import type { Selection } from "./useSelection";
import type { NavigationState } from "./useNavigationState";

type Input = Pick<EditorSession, "state" | "doc" | "built"> &
  Pick<PlacementDraft, "placementLimits"> &
  Pick<
    Selection,
    "selectionLocked" | "selectedObjects" | "object" | "selected"
  > &
  Pick<NavigationState, "compare" | "proportions">;

export function useTransforms(props: Input) {
  const {
    state,
    doc,
    built,
    placementLimits,
    selectionLocked,
    selectedObjects,
    object,
    selected,
    compare,
    proportions,
  } = props;
  const updateNode = (id: string, edit: (n: SceneNode) => void) =>
    state.commit((d) => {
      const n = d.nodes.find((n) => n.id === id);
      if (n) edit(n);
    });
  const placementValidator = useMemo(
    () => (doc && built ? createPlacementValidator(doc, built.map) : null),
    [doc, built],
  );
  const checkPlacement = (matrices: Record<string, number[]>) => {
    if (placementLimits) placementValidator?.(matrices);
  };
  const transform = (id: string, matrix: number[]) =>
    transforms({ [id]: matrix });
  const transforms = (matrices: Record<string, number[]>) => {
    checkPlacement(matrices);
    state.commit((d) => {
      for (const n of d.nodes)
        if (
          matrices[n.id] &&
          !transformLocked(d.nodes, n.id) &&
          matrices[n.id].some((v, i) => Math.abs(v - n.matrix[i]) > 1e-9)
        )
          n.matrix = matrices[n.id];
    });
  };
  const transformTogether = (delta: Matrix4) => {
    if (selectionLocked || !selectedObjects.length || compare) return;
    const transaction = new TransformSession(selectedObjects, new Matrix4());
    try {
      if (transaction.preview(delta)) transforms(transaction.result());
    } finally {
      transaction.restore();
    }
  };
  const dims = object ? localDimensions(object) : new Vector3();
  const physicalScale = object
    ? new Vector3().setFromMatrixScale(object.matrixWorld)
    : new Vector3(1, 1, 1);
  const matrix = selected
    ? new Matrix4().fromArray(selected.matrix)
    : new Matrix4();
  const pos = new Vector3(),
    rot = new Quaternion(),
    scale = new Vector3();
  matrix.decompose(pos, rot, scale);
  const euler = new Euler().setFromQuaternion(rot);
  const shear = hasShear(matrix);
  const editTransform = (
    part: "position" | "rotation" | "scale",
    axis: number,
    value: number,
  ) => {
    if (!selected || shear) return;
    const p = pos.clone(),
      q = rot.clone(),
      s = scale.clone();
    if (part === "position") p.setComponent(axis, value);
    if (part === "rotation") {
      const r = new Euler().setFromQuaternion(q);
      if (axis === 0) r.x = (value * Math.PI) / 180;
      if (axis === 1) r.y = (value * Math.PI) / 180;
      if (axis === 2) r.z = (value * Math.PI) / 180;
      q.setFromEuler(r);
    }
    if (part === "scale") {
      if (selected.roomConfig)
        throw Error(
          uiText(
            "Edita ancho, fondo y altura con «Editar medidas de estancia».",
          ),
        );
      if (value <= 0 || value > 100)
        throw Error(uiText("Escala permitida: mayor que 0 y hasta 100"));
      const signed = value * Math.sign(s.getComponent(axis));
      if (proportions && !selected.wallConfig)
        s.multiplyScalar(signed / s.getComponent(axis));
      else s.setComponent(axis, signed);
      if (selected.wallConfig && axis === 1)
        p.y += (value - Math.abs(scale.y)) / 2;
    }
    transform(selected.id, new Matrix4().compose(p, q, s).toArray());
  };
  return {
    updateNode,
    checkPlacement,
    transform,
    transforms,
    transformTogether,
    dims,
    physicalScale,
    pos,
    rot,
    scale,
    euler,
    shear,
    editTransform,
  };
}
export type Transforms = ReturnType<typeof useTransforms>;
