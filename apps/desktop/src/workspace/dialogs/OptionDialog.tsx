import { DialogBox } from "../../EditorChrome";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Options } from "../useOptions";
import type { Selection } from "../useSelection";
import type { EditorSession } from "../useEditorSession";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<
    Options,
    | "optionCreate"
    | "optionName"
    | "setOptionName"
    | "optionType"
    | "setOptionType"
    | "alternativeId"
    | "setAlternativeId"
    | "optionColors"
    | "setOptionColors"
    | "optionLabels"
    | "setOptionLabels"
  > &
  Pick<Selection, "isMesh" | "selected"> &
  Pick<EditorSession, "doc">;

export function OptionDialog(props: Input) {
  const {
    dialog,
    setDialog,
    optionCreate,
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
    isMesh,
    selected,
    doc,
  } = props;
  return (
    <DialogBox
      title="Opción para el cliente"
      description="Estas opciones declarativas se guardan con el proyecto y se publican con el visor."
      open={dialog === "option"}
      onClose={() => setDialog(null)}
      footer={
        <button
          className="primary"
          onClick={optionCreate}
          disabled={!optionName.trim()}
        >
          Crear opción
        </button>
      }
    >
      <label>
        Etiqueta
        <input
          value={optionName}
          onChange={(e) => setOptionName(e.target.value)}
        />
      </label>
      <label>
        Tipo
        <select
          value={optionType}
          aria-label="Tipo de opción"
          onChange={(e) => setOptionType(e.target.value as typeof optionType)}
        >
          {isMesh && (
            <>
              <option value="color">Color</option>
              <option value="material">
                Acabado: color, rugosidad y metal
              </option>
            </>
          )}
          <option value="visibility">Visibilidad</option>
          <option value="model">Modelo alternativo</option>
        </select>
      </label>
      {optionType === "model" && (
        <>
          <label>
            Modelo alternativo de esta escena
            <select
              aria-label="Modelo alternativo de esta escena"
              value={alternativeId}
              onChange={(e) => setAlternativeId(e.target.value)}
            >
              <option value="">Elige un grupo o modelo</option>
              {doc?.nodes
                .filter((n) => n.id !== selected?.id)
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} · {n.id.slice(0, 4)}
                  </option>
                ))}
            </select>
          </label>
          <p>
            Se alinea el centro de apoyo inferior de ambos modelos. Cada uno
            conserva su tamaño y orientación; revisa el encuadre antes de
            publicar.
          </p>
        </>
      )}
      {optionType !== "visibility" &&
        optionType !== "model" &&
        optionColors.map((c, i) => (
          <div className="row" key={i}>
            <input
              aria-label={`Color ${i + 1}`}
              type="color"
              value={c}
              onChange={(e) =>
                setOptionColors((v) =>
                  v.map((x, j) => (j === i ? e.target.value : x)),
                )
              }
            />
            <input
              aria-label={`Nombre del acabado ${i + 1}`}
              value={optionLabels[i]}
              onChange={(e) =>
                setOptionLabels((v) =>
                  v.map((x, j) => (j === i ? e.target.value : x)),
                )
              }
            />
          </div>
        ))}
    </DialogBox>
  );
}
