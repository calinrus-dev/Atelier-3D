import { t as uiText } from "../../../../../packages/i18n";
import { Configurator } from "../../../../../packages/viewer-runtime/Configurator";
import { native } from "../../backend";
import type { ExportSettings } from "../useExportSettings";
import type { Feedback } from "../useFeedback";
import type { WebExport } from "../useWebExport";

type Input = Pick<
  ExportSettings,
  | "presentation"
  | "presentationCache"
  | "setPresentation"
  | "setPresentationCache"
> &
  Pick<Feedback, "run"> &
  Pick<WebExport, "exportWeb">;

export function PresentationOverlay(props: Input) {
  const {
    presentation,
    presentationCache,
    setPresentation,
    setPresentationCache,
    run,
    exportWeb,
  } = props;
  return (
    <>
      {presentation && presentationCache && (
        <div className="presentation-overlay">
          <header>
            <span>
              {uiText("Presentación ·")} {presentation.title}
            </span>
            <button
              onClick={() => {
                setPresentation(null);
                void presentationCache.dispose();
                setPresentationCache(null);
              }}
            >
              {uiText("Volver al editor")}
            </button>
          </header>
          <Configurator
            scene={presentation.scene}
            cache={presentationCache}
            title={presentation.title}
            offer={presentation.offer}
            onOpenXRBrowser={
              native
                ? () =>
                    void run(uiText("Preparando vista en navegador…"), () =>
                      exportWeb(true),
                    )
                : undefined
            }
          />
        </div>
      )}
    </>
  );
}
