import { t as uiText } from "../../../packages/i18n";
import { useEffect, useRef } from "react";
import { create } from "zustand";
import {
  frameCount,
  type CameraState,
  type Project,
} from "../../../packages/document";
import type { AssetCache } from "../../../packages/scene-core";
import { invoke, native } from "./backend";
import { renderVideo, type VideoResult } from "./video-export";
import { playSound } from "../../../packages/ui/sound";
import { runQueuedExports } from "./video-queue";

type Stop = "pause" | "cancel" | null;
type JobState = {
  active: boolean;
  id: string | null;
  frames: number;
  frame: number;
  phase: string;
  canPause: boolean;
  stop: Stop;
};
const initial: JobState = {
  active: false,
  id: null,
  frames: 1,
  frame: 0,
  phase: "",
  canPause: true,
  stop: null,
};
export const useVideoJob = create<JobState>(() => initial);
export const useVideoQueue = create<{
  active: boolean;
  stop: boolean;
  completed: number;
  total: number;
}>(() => ({ active: false, stop: false, completed: 0, total: 0 }));
export function stopVideoQueue() {
  useVideoQueue.setState({ stop: true });
  stopVideoExport("pause");
}

export function stopVideoExport(stop: Exclude<Stop, null>) {
  const state = useVideoJob.getState();
  if (!state.active || state.stop || (stop === "pause" && !state.canPause))
    return;
  useVideoJob.setState({ stop });
  // During encoding the native subprocess must be interrupted. Frame rendering
  // and pausing finish the current write before closing the job in renderVideo.
  if (stop === "cancel" && !state.canPause && state.id)
    void invoke("video_cancel", { id: state.id }).catch(() => {});
}

/** App subscribes only to active/inactive; per-frame progress stays in the panel. */
export function useVideoExport({
  doc,
  getCamera,
  cache,
  settings,
  onOutput,
  onNotice,
  onPhase,
}: {
  doc: Project | null;
  getCamera: () => CameraState | undefined;
  cache: AssetCache;
  settings: {
    resolution: string;
    fps: number;
    seconds: number;
    quality: string;
    source: "orbit" | "sequence";
    orbitDegrees: number;
    transparent: boolean;
  };
  onOutput: (result: VideoResult | null) => void;
  onNotice: (text: string) => void;
  onPhase: (text: string) => void;
}) {
  const active = useVideoJob((s) => s.active),
    owned = useRef(false);
  useEffect(
    () => () => {
      if (owned.current) stopVideoExport("pause");
    },
    [],
  );
  const request = (mp4: boolean, resume = false) => {
    if (!doc) throw Error(uiText("Abre un proyecto antes de exportar"));
    const [width, height] = settings.resolution.split("x").map(Number);
    return {
      spec: {
        width,
        height,
        fps: settings.fps,
        frames: resume ? 1 : frameCount(settings.seconds, settings.fps),
        mp4,
        quality: settings.quality,
        soundtrack: doc.film?.soundtrack ?? false,
        volume: doc.film?.volume ?? 0.3,
      },
      snapshot: {
        document: structuredClone({
          ...doc,
          camera: getCamera() ?? doc.camera,
        }),
        source: settings.source,
        orbitDegrees: settings.orbitDegrees,
        transparent: settings.transparent,
      },
    };
  };
  const enqueueVideo = async (mp4: boolean) => {
    if (!native)
      throw Error(
        uiText("La cola está disponible en el ejecutable de escritorio."),
      );
    await invoke("video_enqueue", request(mp4));
    onNotice(
      uiText(
        "Trabajo añadido a la cola con una copia del proyecto y la cámara actuales.",
      ),
    );
  };
  const performExport = async (
    mp4: boolean,
    resumeId?: string,
  ): Promise<boolean> => {
    if (!doc) return false;
    if (!native)
      throw Error(
        uiText("El vídeo se exporta en el ejecutable de escritorio."),
      );
    if (useVideoJob.getState().active)
      throw Error(uiText("Ya hay una exportación en curso."));
    useVideoJob.setState({ ...initial, active: true });
    owned.current = true;
    onOutput(null);
    try {
      const result = await renderVideo({
        ...request(mp4, !!resumeId),
        cache,
        resumeId,
        canceled: () => useVideoJob.getState().stop !== null,
        discarded: () => useVideoJob.getState().stop === "cancel",
        onJob: (id) => useVideoJob.setState({ id }),
        onProgress: (frame) => useVideoJob.setState({ frame }),
        onStart: (frames) => useVideoJob.setState({ frames }),
        onEncoding: () => useVideoJob.setState({ canPause: false }),
        onPhase: (phase) => {
          useVideoJob.setState({ phase });
          onPhase(phase);
        },
      });
      onOutput(result);
      onNotice(uiText("Exportación terminada y verificada."));
      playSound("complete");
      return true;
    } catch (error) {
      const stop = useVideoJob.getState().stop;
      if (stop)
        onNotice(
          stop === "pause"
            ? uiText("Exportación pausada. Continúa desde Trabajos pendientes.")
            : uiText("Exportación cancelada."),
        );
      else throw error;
      return false;
    } finally {
      owned.current = false;
      useVideoJob.setState({ active: false, id: null });
    }
  };
  const exportVideo = async (mp4: boolean, resumeId?: string) => {
    await performExport(mp4, resumeId);
  };
  const runQueue = async (ids: string[]) => {
    if (active || useVideoQueue.getState().active)
      throw Error(uiText("Ya hay una exportación en curso."));
    useVideoQueue.setState({
      active: true,
      stop: false,
      completed: 0,
      total: ids.length,
    });
    try {
      const completed = await runQueuedExports(
        ids,
        (id) => performExport(true, id),
        () => useVideoQueue.getState().stop,
        (completed) => useVideoQueue.setState({ completed }),
      );
      onNotice(
        uiText(
          "{0} de {1} trabajos terminados. Los demás permanecen en la cola.",
          [completed, ids.length],
        ),
      );
    } finally {
      useVideoQueue.setState({ active: false });
    }
  };
  return { videoActive: active, exportVideo, enqueueVideo, runQueue };
}
