import { publication } from "../../../../packages/export-core";
import { rememberOffer } from "../../../../packages/export-core/client-offer";
import type { ProjectCommands } from "./useProjectCommands";
import { createPublicationCache } from "../../../../packages/export-core/publication-cache";
import { cache } from "./scene-cache";
import type { EditorSession } from "./useEditorSession";
import type { ExportSettings } from "./useExportSettings";

type Input = Pick<EditorSession, "doc" | "cameraRef" | "state"> &
  Pick<ProjectCommands, "save"> &
  Pick<
    ExportSettings,
    | "setPresentationCache"
    | "setPresentation"
    | "publishCommercial"
    | "studioName"
  >;

export function usePresentation(props: Input) {
  const {
    doc,
    cameraRef,
    setPresentationCache,
    setPresentation,
    state,
    save,
    publishCommercial,
    studioName,
  } = props;
  const showPresentation = async () => {
    if (!doc) return;
    const result = await publication(
      { ...doc, camera: cameraRef.current ?? doc.camera },
      cache,
      {
        scenarios: true,
        commercialStudio: publishCommercial ? studioName : undefined,
      },
    );
    const offer = result.manifest.offer;
    if (offer) {
      state.commit((d) => rememberOffer(d, offer));
      await save();
    }
    const pc = await createPublicationCache(result);
    setPresentationCache(pc);
    setPresentation(result.manifest);
  };
  return { showPresentation };
}
export type Presentation = ReturnType<typeof usePresentation>;
