import { t as uiText } from "../../../../packages/i18n";
import { native, invoke, saveOutput } from "../backend";
import {
  extractWorld,
  exportGLB,
  loadGLB,
  disposeSource,
} from "../../../../packages/scene-core";
import { playSound } from "../../../../packages/ui/sound";
import type { ExportResult } from "./contracts";
import type { EditorSession } from "./useEditorSession";
import type { Selection } from "./useSelection";
import type { ExportSettings } from "./useExportSettings";
import type { Feedback } from "./useFeedback";
import type { ProjectCommands } from "./useProjectCommands";

type Input = Pick<EditorSession, "doc" | "built" | "state" | "cameraRef"> &
  Pick<Selection, "selected" | "activeRoom"> &
  Pick<
    ExportSettings,
    "videoSource" | "setOutput" | "resolution" | "transparent"
  > &
  Pick<Feedback, "setNotice"> &
  Pick<ProjectCommands, "renderImage">;

export function useOutputCommands(props: Input) {
  const {
    doc,
    built,
    state,
    cameraRef,
    selected,
    activeRoom,
    videoSource,
    setOutput,
    resolution,
    transparent,
    setNotice,
    renderImage,
  } = props;
  const recordOutput = async (result: ExportResult, kind: string) => {
    if (!native || !doc) return;
    await invoke("output_record", {
      item: {
        exportId: result.id,
        path: result.path,
        projectId: doc.id,
        name: uiText("{0} · {1}", [
          kind === "glb" ? (selected?.name ?? doc.name) : doc.name,
          kind.toUpperCase(),
        ]),
        kind,
        room:
          kind === "mp4" && videoSource === "sequence"
            ? "Secuencia de estancias"
            : (activeRoom?.name ?? "Escena completa"),
        created: new Date().toISOString(),
      },
    });
  };
  const exportSelection = async () => {
    if (!built || !selected)
      throw Error(uiText("Selecciona un objeto en la jerarquía"));
    const group = extractWorld(built.group, new Set(state.selection));
    const bytes = await exportGLB(group);
    const loaded = await loadGLB(bytes);
    disposeSource(loaded.root);
    const result = await saveOutput("glb", bytes);
    setOutput(result);
    await recordOutput(result, "glb");
    setNotice(uiText("GLB independiente exportado y vuelto a cargar."));
    playSound("complete");
  };
  const exportImage = async () => {
    if (!doc) return;
    const [w, h] = resolution.split("x").map(Number);
    const result = await saveOutput(
      "png",
      await renderImage(
        { ...doc, camera: cameraRef.current ?? doc.camera },
        w,
        h,
        transparent,
      ),
    );
    setOutput(result);
    await recordOutput(result, "png");
    setNotice(uiText("PNG renderizado a la resolución de salida."));
    playSound("complete");
  };
  return { recordOutput, exportSelection, exportImage };
}
export type OutputCommands = ReturnType<typeof useOutputCommands>;
