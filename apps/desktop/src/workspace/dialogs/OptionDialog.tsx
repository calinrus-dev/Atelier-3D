import { t as uiText } from "../../../../../packages/i18n";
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
      title={uiText("Opción para el cliente")}
      description={uiText(
        "Estas opciones declarativas se guardan con el proyecto y se publican con el visor.",
      )}
      open={dialog === "option"}
      onClose={() => setDialog(null)}
      footer={
        <button
          className="primary"
          onClick={optionCreate}
          disabled={!optionName.trim()}
        >
          {uiText("Crear opción")}
        </button>
      }
    >
      <label>
        {uiText("Etiqueta")}
        <input
          value={optionName}
          onChange={(e) => setOptionName(e.target.value)}
        />
      </label>
      <label>
        {uiText("Tipo")}
        <select
          value={optionType}
          aria-label={uiText("Tipo de opción")}
          onChange={(e) => setOptionType(e.target.value as typeof optionType)}
        >
          {isMesh && (
            <>
              <option value="color">{uiText("Color")}</option>
              <option value="material">
                {uiText("Acabado: color, rugosidad y metal")}
              </option>
            </>
          )}
          <option value="visibility">{uiText("Visibilidad")}</option>
          <option value="model">{uiText("Modelo alternativo")}</option>
        </select>
      </label>
      {optionType === "model" && (
        <>
          <label>
            {uiText("Modelo alternativo de esta escena")}
            <select
              aria-label={uiText("Modelo alternativo de esta escena")}
              value={alternativeId}
              onChange={(e) => setAlternativeId(e.target.value)}
            >
              <option value="">{uiText("Elige un grupo o modelo")}</option>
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
            {uiText(
              "Se alinea el centro de apoyo inferior de ambos modelos. Cada uno conserva su tamaño y orientación; revisa el encuadre antes de publicar.",
            )}
          </p>
        </>
      )}
      {optionType !== "visibility" &&
        optionType !== "model" &&
        optionColors.map((c, i) => (
          <div className="row" key={i}>
            <input
              aria-label={uiText("Color {0}", [i + 1])}
              type="color"
              value={c}
              onChange={(e) =>
                setOptionColors((v) =>
                  v.map((x, j) => (j === i ? e.target.value : x)),
                )
              }
            />
            <input
              aria-label={uiText("Nombre del acabado {0}", [i + 1])}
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
