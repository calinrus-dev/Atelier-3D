import { t as uiText } from "../../../../../packages/i18n";
import { ArrangementPanel } from "../../ArrangementPanel";
import { mergeRooms } from "../../../../../packages/scene-core/apartment";
import { NumberField } from "../../Fields";
import { Vector3, Matrix4, Box3 } from "three";
import { cache } from "../scene-cache";
import type { EditorSession } from "../useEditorSession";
import type { ObjectCommands } from "../useObjectCommands";
import type { Selection } from "../useSelection";
import type { PlacementDraft } from "../usePlacementDraft";
import type { Transforms } from "../useTransforms";
import type { RoomDraft } from "../useRoomDraft";
import type { Feedback } from "../useFeedback";
import type { Catalogs } from "../useCatalogs";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { NavigationState } from "../useNavigationState";

type Input = Pick<EditorSession, "state" | "doc" | "built"> &
  Pick<ObjectCommands, "duplicate" | "removeSelection"> &
  Pick<
    Selection,
    | "selected"
    | "selectedRoots"
    | "selectionLocked"
    | "selectionPivot"
    | "selectedObjects"
  > &
  Pick<PlacementDraft, "placementLimits"> &
  Pick<Transforms, "transforms" | "transformTogether"> &
  Pick<RoomDraft, "setActiveRoomId"> &
  Pick<Feedback, "setError"> &
  Pick<Catalogs, "setLibName"> &
  Pick<WorkspaceLayout, "setDialog"> &
  Pick<NavigationState, "compare" | "proportions" | "setProportions">;

export function MultipleInspector(props: Input) {
  const {
    state,
    doc,
    built,
    duplicate,
    removeSelection,
    selected,
    selectedRoots,
    selectionLocked,
    selectionPivot,
    selectedObjects,
    placementLimits,
    transforms,
    transformTogether,
    setActiveRoomId,
    setError,
    setLibName,
    setDialog,
    compare,
    proportions,
    setProportions,
  } = props;
  if (!doc) return null;
  return (
    <section className="multiple-inspector">
      <h3>
        {state.selection.length} {uiText("piezas seleccionadas")}
      </h3>
      <p>
        {uiText(
          "Se mueven, giran y cambian de tamaño juntas alrededor de su centro. Ctrl o Mayús + clic añade o quita piezas.",
        )}
      </p>
      <div className="row">
        <button onClick={duplicate}>{uiText("Duplicar selección")}</button>
        <button onClick={removeSelection}>{uiText("Quitar selección")}</button>
      </div>
      <ArrangementPanel
        doc={doc}
        built={built}
        ids={state.selection}
        primary={selected!.id}
        cache={cache}
        limits={placementLimits}
        transforms={transforms}
        commit={state.commit}
        onSelect={state.selectMany}
      />
      {selectedRoots.length >= 2 &&
        selectedRoots.every((n) => n.roomConfig) && (
          <button
            onClick={() => {
              try {
                let id = "";
                state.commit((d) => {
                  id = mergeRooms(
                    d,
                    selectedRoots.map((n) => n.id),
                  );
                });
                setActiveRoomId(id);
                state.select(id);
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              }
            }}
          >
            {uiText("Combinar estancias")}
          </button>
        )}
      <button
        onClick={() => {
          setLibName("Conjunto de piezas");
          setDialog("library");
        }}
      >
        {uiText("Guardar conjunto")}
      </button>
      {selectionLocked && (
        <p className="warning">
          {uiText(
            "Hay una pieza o un grupo padre bloqueado. Desbloquéalo para transformar el conjunto.",
          )}
        </p>
      )}
      <fieldset disabled={selectionLocked || !!compare}>
        <h3>{uiText("Centro del conjunto")}</h3>
        <div className="triple">
          {["X", "Y", "Z"].map((axis, i) => (
            <NumberField
              key={axis}
              label={uiText("Centro {0}", [axis])}
              unit="m"
              value={selectionPivot.getComponent(i)}
              onChange={(v) => {
                const delta = new Vector3();
                delta.setComponent(i, v - selectionPivot.getComponent(i));
                transformTogether(
                  new Matrix4().makeTranslation(delta.x, delta.y, delta.z),
                );
              }}
            />
          ))}
        </div>
        <NumberField
          label={uiText("Girar conjunto")}
          unit="°"
          value={0}
          onChange={(v) =>
            transformTogether(
              new Matrix4()
                .makeTranslation(...selectionPivot.toArray())
                .multiply(new Matrix4().makeRotationY((v * Math.PI) / 180))
                .multiply(
                  new Matrix4().makeTranslation(
                    ...selectionPivot.clone().negate().toArray(),
                  ),
                ),
            )
          }
        />
        <label className="check">
          <input
            type="checkbox"
            checked={proportions}
            onChange={(e) => setProportions(e.target.checked)}
          />
          {uiText("Mantener proporciones")}
        </label>
        <button
          onClick={() => {
            const bounds = new Box3();
            selectedObjects.forEach((o) => bounds.expandByObject(o));
            if (!bounds.isEmpty())
              transformTogether(
                new Matrix4().makeTranslation(0, -bounds.min.y, 0),
              );
          }}
        >
          {uiText("Apoyar conjunto en suelo")}
        </button>
      </fieldset>
    </section>
  );
}
