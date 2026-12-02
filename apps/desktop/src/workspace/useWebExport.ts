import { t as uiText } from "../../../../packages/i18n";
import { native, invoke, base64 } from "../backend";
import { publication, framerWrapper } from "../../../../packages/export-core";
import { rememberOffer } from "../../../../packages/export-core/client-offer";
import { createPublicationCache } from "../../../../packages/export-core/publication-cache";
import { playSound } from "../../../../packages/ui/sound";
import { cache } from "./scene-cache";
import type { ExportResult } from "./contracts";
import type { EditorSession } from "./useEditorSession";
import type { ExportSettings } from "./useExportSettings";
import type { ProjectCommands } from "./useProjectCommands";
import type { OutputCommands } from "./useOutputCommands";
import type { WorkspaceLayout } from "./useWorkspaceLayout";

type Input = Pick<EditorSession, "doc" | "cameraRef" | "state"> &
  Pick<
    ExportSettings,
    | "publishScenarios"
    | "publishCommercial"
    | "studioName"
    | "publishAR"
    | "setOutput"
    | "setPreview"
    | "setExternalPreview"
  > &
  Pick<ProjectCommands, "renderImage" | "save"> &
  Pick<OutputCommands, "recordOutput"> &
  Pick<WorkspaceLayout, "setDialog">;

export function useWebExport(props: Input) {
  const {
    doc,
    cameraRef,
    publishScenarios,
    publishCommercial,
    studioName,
    state,
    save,
    publishAR,
    setOutput,
    setPreview,
    setExternalPreview,
    renderImage,
    recordOutput,
    setDialog,
  } = props;
  const exportWeb = async (external = false) => {
    if (!doc) return;
    if (!native)
      throw Error(
        uiText(
          "La publicación con vista previa está disponible en el ejecutable de escritorio.",
        ),
      );
    const frozen = { ...doc, camera: cameraRef.current ?? doc.camera };
    const pub = await publication(frozen, cache, {
      scenarios: publishScenarios,
      commercialStudio: publishCommercial ? studioName : undefined,
    });
    const exportCache = await createPublicationCache(pub);
    let arFiles: Record<string, ArrayBuffer> = {};
    let poster: Uint8Array;
    try {
      if (publishAR) {
        const ids = pub.manifest.scene.nodes
          .filter(
            (n) =>
              n.catalogId &&
              !n.surfaceRole &&
              !n.roomConfig &&
              (!n.support || n.support === "floor"),
          )
          .map((n) => n.id);
        if (!ids.length)
          throw Error(
            uiText(
              "La publicación no contiene piezas de catálogo apoyadas en el suelo para AR.",
            ),
          );
        const { exportARObjects } =
          await import("../../../../packages/export-core/ar");
        const ar = await exportARObjects(pub.manifest.scene, exportCache, ids);
        pub.manifest.ar = ar.models;
        arFiles = ar.files;
      }
      poster = await renderImage(
        pub.manifest.scene,
        1280,
        720,
        false,
        exportCache,
      );
    } finally {
      await exportCache.dispose();
    }
    const result = await invoke<ExportResult>("export_web", {
      manifest: pub.manifest,
      data: base64(pub.bytes),
      poster: base64(poster),
      wrapper: framerWrapper,
      additionalAssets: Object.fromEntries(
        Object.entries(pub.additionalAssets).map(([h, data]) => [
          h,
          base64(data),
        ]),
      ),
      arFiles: Object.fromEntries(
        Object.entries(arFiles).map(([name, data]) => [name, base64(data)]),
      ),
    });
    const offer = pub.manifest.offer;
    if (offer) {
      state.commit((d) => rememberOffer(d, offer));
      await save();
    }
    setOutput(result);
    await recordOutput(result, "web");
    setPreview(await invoke<string>("preview_web", { id: result.id }));
    setExternalPreview(false);
    if (external) {
      await invoke("preview_open_browser");
      setExternalPreview(true);
    }
    setDialog(null);
    playSound("complete");
  };
  return { exportWeb };
}
export type WebExport = ReturnType<typeof useWebExport>;
