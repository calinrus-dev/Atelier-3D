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
              <strong>Vista previa de la publicación exportada</strong>
              <small>{output?.path} · servidor local, sin editor</small>
              {externalPreview && (
                <small>
                  Mantén Atelier abierto mientras recorres la vista en el
                  navegador.
                </small>
              )}
            </div>
            <div className="row">
              <button
                onClick={() =>
                  void run("Abriendo navegador…", async () => {
                    await invoke("preview_open_browser");
                    setExternalPreview(true);
                  })
                }
              >
                Abrir en navegador
              </button>
              <button onClick={() => void invoke("reveal_exports")}>
                Abrir carpeta
              </button>
              <button
                onClick={() => {
                  setPreview("");
                  void invoke("preview_stop");
                }}
              >
                Volver al editor
              </button>
            </div>
          </header>
          <iframe
            src={preview}
            title="Publicación exportada independiente"
            allow="xr-spatial-tracking; fullscreen"
            allowFullScreen
          />
        </div>
      )}
    </>
  );
}
