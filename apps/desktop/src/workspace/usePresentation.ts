import { publication } from "../../../../packages/export-core";
import { createPublicationCache } from "../../../../packages/export-core/publication-cache";
import { cache } from "./scene-cache";
import type { EditorSession } from "./useEditorSession";
import type { ExportSettings } from "./useExportSettings";

type Input = Pick<EditorSession, "doc" | "cameraRef"> &
  Pick<ExportSettings, "setPresentationCache" | "setPresentation">;

export function usePresentation(props: Input) {
  const { doc, cameraRef, setPresentationCache, setPresentation } = props;
  const showPresentation = async () => {
    if (!doc) return;
    const result = await publication(
      { ...doc, camera: cameraRef.current ?? doc.camera },
      cache,
      { scenarios: true },
    );
    const pc = await createPublicationCache(result);
    setPresentationCache(pc);
    setPresentation(result.manifest);
  };
  return { showPresentation };
}
export type Presentation = ReturnType<typeof usePresentation>;
