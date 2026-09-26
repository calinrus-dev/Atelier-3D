import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Feedback } from "../useFeedback";
import type { ModelImport } from "../useModelImport";
import type { Selection } from "../useSelection";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<Feedback, "busy" | "run"> &
  Pick<
    ModelImport,
    | "staged"
    | "confirmImport"
    | "setStaged"
    | "importUnits"
    | "setImportUnits"
    | "importUp"
    | "setImportUp"
    | "importMode"
    | "setImportMode"
  > &
  Pick<Selection, "activeRoom">;

export function ImportDialog(props: Input) {
  const {
    dialog,
    setDialog,
    busy,
    run,
    staged,
    confirmImport,
    setStaged,
    importUnits,
    setImportUnits,
    importUp,
    setImportUp,
    importMode,
    setImportMode,
    activeRoom,
  } = props;
  return (
    <DialogBox
      title={uiText("Importar modelo")}
      description={uiText(
        "Revisa la estructura real del archivo antes de incorporarlo.",
      )}
      open={dialog === "import"}
      footer={
        <button
          className="primary"
          disabled={!!busy || !staged}
          onClick={() =>
            void run(uiText("Incorporando escena…"), confirmImport)
          }
        >
          {uiText("Confirmar importación")}
        </button>
      }
      onClose={() => {
        setDialog(null);
        setStaged(null);
      }}
    >
      {staged && (
        <>
          <div className="import-facts">
            <strong>{staged.name}</strong>
            <span>
              {(staged.bytes / 1048576).toFixed(2)} {uiText("MB ·")}{" "}
              {staged.nodes.length} {uiText("nodos")}
            </span>
          </div>
          <p>
            {uiText(
              "Se conservan jerarquía, matrices y materiales compatibles. Los nombres no se usan como identificadores.",
            )}
          </p>
          {staged.nodes.length <= 2 && (
            <p className="warning">
              {uiText(
                "El archivo puede contener una malla fusionada. No se han reconocido muebles independientes.",
              )}
            </p>
          )}
          <div className="double">
            <label>
              {uiText("Unidades del archivo")}
              <select
                value={importUnits}
                onChange={(e) =>
                  setImportUnits(e.target.value as typeof importUnits)
                }
              >
                <option value="m">{uiText("Metros · glTF estándar")}</option>
                <option value="cm">{uiText("Centímetros")}</option>
                <option value="mm">{uiText("Milímetros")}</option>
                <option value="in">{uiText("Pulgadas")}</option>
                <option value="ft">{uiText("Pies")}</option>
              </select>
            </label>
            <label>
              {uiText("Eje vertical")}
              <select
                value={importUp}
                onChange={(e) => setImportUp(e.target.value as typeof importUp)}
              >
                <option value="Y">{uiText("Y · glTF estándar")}</option>
                <option value="Z">Z</option>
              </select>
            </label>
          </div>
          <p className="field-help">
            {uiText(
              "Atelier trabaja en metros. Corrige estos valores solo si el archivo se exportó sin convertir sus unidades o ejes.",
            )}
          </p>
          {staged.warnings.map((w) => (
            <p className="warning" key={w}>
              {w}
            </p>
          ))}
          <label>
            {uiText("Destino")}
            <select
              value={importMode}
              onChange={(e) => setImportMode(e.target.value)}
            >
              <option value="scene">{uiText("Importar como escena")}</option>
              {activeRoom && (
                <option value="furniture">
                  {uiText("Añadir modelo a")} {activeRoom.name}
                </option>
              )}
              <option value="library">
                {uiText("Añadir a biblioteca como escena reutilizable")}
              </option>
              <option value="both">{uiText("Escena y biblioteca")}</option>
            </select>
          </label>
          <p>
            {uiText(
              "Después podrás confirmar los grupos que quieras guardar como modelos.",
            )}
          </p>
        </>
      )}
    </DialogBox>
  );
}
