import { NumberField } from "../../Fields";
import type { Support } from "../../../../../packages/viewer-runtime/Placement";
import { Box3, Vector3, Matrix4 } from "three";
import type { Selection } from "../useSelection";
import type { EditorSession } from "../useEditorSession";
import type { RoomDraft } from "../useRoomDraft";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Transforms } from "../useTransforms";
import type { NavigationState } from "../useNavigationState";

type Input = Pick<
  Selection,
  "selected" | "selectionLocked" | "object" | "activeRoom"
> &
  Pick<EditorSession, "doc" | "built"> &
  Pick<RoomDraft, "setRoomEditId" | "setRoom"> &
  Pick<WorkspaceLayout, "setDialog"> &
  Pick<
    Transforms,
    | "shear"
    | "pos"
    | "editTransform"
    | "euler"
    | "updateNode"
    | "dims"
    | "physicalScale"
    | "scale"
    | "transform"
    | "rot"
  > &
  Pick<
    NavigationState,
    | "compare"
    | "navigationSettings"
    | "changeNavigation"
    | "proportions"
    | "setProportions"
  >;

export function TransformInspector(props: Input) {
  const {
    selected,
    selectionLocked,
    object,
    activeRoom,
    doc,
    built,
    setRoomEditId,
    setRoom,
    setDialog,
    shear,
    pos,
    editTransform,
    euler,
    updateNode,
    dims,
    physicalScale,
    scale,
    transform,
    rot,
    compare,
    navigationSettings,
    changeNavigation,
    proportions,
    setProportions,
  } = props;
  if (!selected || !doc) return null;
  return (
    <section>
      <h3>{selected.surfaceRole ? "Geometría" : "Colocación"}</h3>
      {selected.roomConfig && (
        <button
          className="room-edit-button"
          onClick={() => {
            const r = selected.roomConfig
              ? selected
              : doc.nodes.find((n) => n.id === selected.parentId)!;
            setRoomEditId(r.id);
            setRoom(r.roomConfig!);
            setDialog("room");
          }}
        >
          Editar medidas de estancia
        </button>
      )}
      {shear ? (
        <p>
          Este nodo contiene cizallamiento. Se conserva su matriz; la edición
          TRS está bloqueada.
        </p>
      ) : (
        <fieldset disabled={selectionLocked || !!compare}>
          <div className="triple">
            {["X", "Y", "Z"].map((axis, i) => (
              <NumberField
                key={axis}
                label={`Posición ${axis}`}
                value={pos.getComponent(i)}
                unit="m"
                onChange={(v) => editTransform("position", i, v)}
              />
            ))}
          </div>
          <NumberField
            label="Giro Y"
            value={(euler.y * 180) / Math.PI}
            unit="°"
            onChange={(v) => editTransform("rotation", 1, v)}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={navigationSettings.advancedAxes}
              onChange={(e) =>
                changeNavigation({
                  advancedAxes: e.target.checked,
                })
              }
            />
            Mostrar ejes avanzados
          </label>
          <label>
            Superficie de movimiento
            <select
              aria-label="Apoyo de la pieza"
              value={selected.support ?? "floor"}
              onChange={(e) =>
                updateNode(selected.id, (n) => {
                  n.support = e.target.value as Support;
                })
              }
            >
              <option value="floor">Suelo · movimiento horizontal</option>
              <option value="surface">Superficie · mantener altura</option>
              <option value="wall">Pared · movimiento vertical</option>
              <option value="ceiling">Techo · mantener altura</option>
            </select>
          </label>
          <h3>Medidas del modelo</h3>
          <div className="triple">
            {["Ancho", "Alto", "Fondo"].map((label, i) => (
              <NumberField
                key={label}
                label={label}
                disabled={!!selected.roomConfig}
                value={
                  dims.getComponent(i) * Math.abs(physicalScale.getComponent(i))
                }
                unit="m"
                onChange={(v) => {
                  if (dims.getComponent(i) > 0)
                    editTransform(
                      "scale",
                      i,
                      v /
                        dims.getComponent(i) /
                        (physicalScale.getComponent(i) /
                          Math.abs(scale.getComponent(i))),
                    );
                }}
              />
            ))}
          </div>
          <p className="field-help">
            Ancho, alto y fondo en metros. Puedes escribir cm o mm. Ajusta una
            medida conocida para calibrar la escala.
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={selected.measured ?? false}
              onChange={(e) =>
                updateNode(selected.id, (n) => {
                  n.measured = e.target.checked;
                })
              }
            />
            He contrastado las medidas reales
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={proportions}
              onChange={(e) => setProportions(e.target.checked)}
            />
            Mantener proporciones
          </label>
          {!proportions && (
            <p className="warning">
              La escala no uniforme deforma geometría y texturas. No crea una
              talla comercial nueva.
            </p>
          )}
          <button
            onClick={() => {
              if (!object) return;
              const bounds = new Box3().setFromObject(object);
              const world = new Vector3().setFromMatrixPosition(
                object.matrixWorld,
              );
              world.y +=
                (activeRoom
                  ? (built?.map
                      .get(activeRoom.id)
                      ?.getWorldPosition(new Vector3()).y ?? 0)
                  : 0) - bounds.min.y;
              object.parent?.worldToLocal(world);
              transform(
                selected.id,
                new Matrix4().compose(world, rot, scale).toArray(),
              );
            }}
          >
            Apoyar en suelo
          </button>
        </fieldset>
      )}
    </section>
  );
}
