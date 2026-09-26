import { t as uiText } from "../../../../../packages/i18n";
import { invoke } from "../../backend";
import type { ExportSettings } from "../useExportSettings";
import type { Feedback } from "../useFeedback";

type Input = Pick<
  ExportSettings,
  "preview" | "output" | "externalPreview" | "setExternalPreview" | "setPreview"
> &
  Pick<Feedback, "run">;

export function WebPreviewOverlay(props: Input) {
  const {
    preview,
    output,
    externalPreview,
    setExternalPreview,
    setPreview,
    run,
  } = props;
  return (
    <>
      {preview && (
        <div className="presentation-overlay">
          <header>
            <div>
              <strong>
                {uiText("Vista previa de la publicación exportada")}
              </strong>
              <small>
                {output?.path} {uiText("· servidor local, sin editor")}
              </small>
              {externalPreview && (
                <small>
                  {uiText(
                    "Mantén Atelier abierto mientras recorres la vista en el navegador.",
                  )}
                </small>
              )}
            </div>
            <div className="row">
              <button
                onClick={() =>
                  void run(uiText("Abriendo navegador…"), async () => {
                    await invoke("preview_open_browser");
                    setExternalPreview(true);
                  })
                }
              >
                {uiText("Abrir en navegador")}
              </button>
              <button onClick={() => void invoke("reveal_exports")}>
                {uiText("Abrir carpeta")}
              </button>
              <button
                onClick={() => {
                  setPreview("");
                  void invoke("preview_stop");
                }}
              >
                {uiText("Volver al editor")}
              </button>
            </div>
          </header>
          <iframe
            src={preview}
            title={uiText("Publicación exportada independiente")}
            allow="xr-spatial-tracking; fullscreen"
            allowFullScreen
          />
        </div>
      )}
    </>
  );
}
