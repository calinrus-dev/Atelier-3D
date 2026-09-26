import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { OutputGallery } from "../../OutputGallery";
import { invoke } from "../../backend";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { Feedback } from "../useFeedback";
import type { ExportSettings } from "../useExportSettings";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "page" | "doc"> &
  Pick<Feedback, "run" | "setNotice"> &
  Pick<
    ExportSettings,
    | "setPreview"
    | "setExternalPreview"
    | "setResolution"
    | "setFps"
    | "setDuration"
    | "setVideoSource"
    | "setVideoQuality"
    | "setOrbitDegrees"
  >;

export function OutputsDialog(props: Input) {
  const { dialog, setDialog, page, doc, run, setPreview, setExternalPreview } =
    props;
  return (
    <DialogBox
      title={uiText("Exportaciones")}
      description={uiText(
        "Archivos generados, con vista previa e historial por proyecto.",
      )}
      open={dialog === "outputs"}
      onClose={() => setDialog(null)}
    >
      <OutputGallery
        projectId={page === "editor" ? doc?.id : undefined}
        onRepeat={
          page === "editor" && doc
            ? (entry) => {
                const r = entry.render;
                if (
                  !r ||
                  !Number.isFinite(r.frames / r.fps) ||
                  r.width > 1920 ||
                  r.height > 1920 ||
                  ![24, 25, 30, 60].includes(r.fps)
                )
                  return;
                props.setResolution(`${r.width}x${r.height}`);
                props.setFps(r.fps);
                props.setDuration(Math.min(180, Math.max(1, r.frames / r.fps)));
                props.setVideoSource(
                  r.source === "sequence" ? "sequence" : "orbit",
                );
                props.setVideoQuality(
                  ["draft", "balanced", "high"].includes(r.quality ?? "")
                    ? r.quality!
                    : "balanced",
                );
                props.setOrbitDegrees(r.orbitDegrees ?? 90);
                props.setNotice(
                  uiText(
                    "Ajustes recuperados. La nueva exportación usará el proyecto abierto actualmente.",
                  ),
                );
                setDialog("export");
              }
            : undefined
        }
        onWeb={(id) => {
          void run(uiText("Abriendo publicación…"), async () => {
            setPreview(await invoke("preview_web", { id }));
            setExternalPreview(false);
            setDialog(null);
          });
        }}
      />
    </DialogBox>
  );
}
