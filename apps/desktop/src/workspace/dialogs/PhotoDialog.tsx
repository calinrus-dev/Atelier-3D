import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { PhotoPanel } from "../../PhotoPanel";
import { cache } from "../scene-cache";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { Scenarios } from "../useScenarios";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "doc" | "cameraRef"> &
  Pick<Scenarios, "displayed">;

export function PhotoDialog(props: Input) {
  const { dialog, setDialog, doc, cameraRef, displayed } = props;
  return (
    <DialogBox
      title={uiText("Foto HD")}
      description={uiText("Captura progresiva en este equipo")}
      open={dialog === "photo"}
      onClose={() => setDialog(null)}
    >
      {dialog === "photo" && doc && (
        <PhotoPanel
          document={{
            ...(displayed ?? doc),
            camera: cameraRef.current ?? doc.camera,
          }}
          cache={cache}
        />
      )}
    </DialogBox>
  );
}
