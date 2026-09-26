import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { FilmPanel } from "../../FilmPanel";
import { native, invoke } from "../../backend";
import { cache } from "../scene-cache";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { ExportSettings } from "../useExportSettings";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "doc" | "state" | "cameraRef"> &
  Pick<ExportSettings, "resolution" | "setVideoSource" | "setEncoder">;

export function FilmDialog(props: Input) {
  const {
    dialog,
    setDialog,
    doc,
    state,
    cameraRef,
    resolution,
    setVideoSource,
    setEncoder,
  } = props;
  return (
    <DialogBox
      title={uiText("Secuencia de vídeo")}
      description={uiText(
        "Ordena estancias y planos. Las cámaras, tiempos y transiciones se guardan con el proyecto.",
      )}
      open={dialog === "film"}
      onClose={() => setDialog(null)}
    >
      {doc && (
        <FilmPanel
          commit={state.commit}
          document={doc}
          cache={cache}
          camera={cameraRef.current ?? doc.camera}
          aspect={
            Number(resolution.split("x")[0]) / Number(resolution.split("x")[1])
          }
          onChange={(shots) =>
            state.commit((d) => {
              d.film = { ...d.film, shots };
            })
          }
          onExport={() => {
            setVideoSource("sequence");
            setDialog("export");
            if (native)
              void invoke<{ version: string }>("encoder_probe")
                .then((r) => setEncoder(r.version))
                .catch((e) => setEncoder(String(e)));
          }}
        />
      )}
    </DialogBox>
  );
}
