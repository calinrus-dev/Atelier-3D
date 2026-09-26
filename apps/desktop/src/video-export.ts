import { t as uiText } from "../../../packages/i18n";
import { Vector3 } from "three";
import { stableCutawayMask } from "../../../packages/scene-core/architecture";
import { filmAudio } from "../../../packages/viewer-runtime/audio";
import { validateProject, type Project } from "../../../packages/document";
import { AssetCache, buildScene } from "../../../packages/scene-core";
import { FilmRenderer } from "../../../packages/viewer-runtime/cinema";
import {
  ImageRenderer,
  orbitCamera,
} from "../../../packages/viewer-runtime/render";
import { invoke } from "./backend";
export interface VideoSpec {
  width: number;
  height: number;
  fps: number;
  frames: number;
  mp4: boolean;
  quality: string;
  soundtrack: boolean;
  volume: number;
}
export interface VideoSnapshot {
  document: Project;
  source: "orbit" | "sequence";
  orbitDegrees: number;
  transparent: boolean;
}
export interface VideoResult {
  id: string;
  path: string;
  verification?: unknown;
}
export async function renderVideo({
  spec: initialSpec,
  snapshot: initialSnapshot,
  resumeId,
  cache,
  canceled,
  discarded = canceled,
  onEncoding,
  onJob,
  onProgress,
  onPhase,
  onStart,
}: {
  spec: VideoSpec;
  snapshot: VideoSnapshot;
  resumeId?: string;
  cache: AssetCache;
  canceled: () => boolean;
  discarded?: () => boolean;
  onEncoding?: () => void;
  onJob: (id: string | null) => void;
  onProgress: (frame: number) => void;
  onPhase: (text: string) => void;
  onStart: (frames: number) => void;
}) {
  let id: string | null = null,
    built: Awaited<ReturnType<typeof buildScene>> | undefined,
    film: FilmRenderer | undefined,
    image: ImageRenderer | undefined;
  try {
    const resumed = resumeId
      ? await invoke<{
          id: string;
          spec: VideoSpec;
          snapshot: VideoSnapshot;
          next: number;
        }>("video_resume", { id: resumeId })
      : null;
    if (resumed) {
      id = resumed.id;
      onJob(id);
    }
    const spec = resumed?.spec ?? initialSpec,
      snapshot = resumed?.snapshot ?? initialSnapshot,
      next = resumed?.next ?? 0;
    const doc = validateProject(snapshot.document);
    onStart(spec.frames);
    onProgress(next);
    id =
      resumed?.id ?? (await invoke<string>("video_start", { spec, snapshot }));
    onJob(id);
    if (spec.mp4) {
      onPhase(uiText("Comprobando codificador…"));
      await invoke("encoder_probe");
    }
    if (
      next < spec.frames ||
      (spec.soundtrack &&
        (doc.film?.audio || doc.nodes.some((n) => n.audio?.enabled)))
    ) {
      onPhase(uiText("Preparando escena…"));
      built = await buildScene(doc, cache);
      if (snapshot.source === "sequence") {
        film = new FilmRenderer(
          built,
          doc,
          doc.film?.shots ?? [],
          spec.width,
          spec.height,
          !spec.mp4 && snapshot.transparent,
        );
        await film.warm();
      } else {
        image = new ImageRenderer(
          built.group,
          spec.width,
          spec.height,
          !spec.mp4 && snapshot.transparent,
          doc.lighting,
        );
        if (doc.lighting?.cutaway !== false)
          image.cutawayMask = stableCutawayMask(
            built.group,
            Array.from(
              { length: 121 },
              (_, i) =>
                new Vector3(
                  ...orbitCamera(doc.camera, i, 121, snapshot.orbitDegrees)
                    .position,
                ),
            ),
          );
        await image.warm(doc.camera);
      }
      onPhase(uiText("Renderizando fotogramas…"));
      for (let frame = next; frame < spec.frames; frame++) {
        if (canceled()) throw Error(uiText("Exportación cancelada"));
        const png = film
          ? await film.png(frame / spec.fps)
          : await image!.png(
              orbitCamera(
                doc.camera,
                frame,
                spec.frames,
                snapshot.orbitDegrees,
              ),
            );
        await invoke("video_frame", png, {
          headers: { "x-job-id": id, "x-frame-index": String(frame) },
        });
        onProgress(frame + 1);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    if (
      spec.mp4 &&
      spec.soundtrack &&
      (doc.film?.audio?.enabled || doc.nodes.some((n) => n.audio?.enabled))
    ) {
      onPhase(uiText("Mezclando audio…"));
      const mixed = await filmAudio(
        doc,
        cache,
        spec.frames / spec.fps,
        (t) => {
          if (film) return film.sampleCamera(t);
          return orbitCamera(
            doc.camera,
            t * spec.fps,
            spec.frames,
            snapshot.orbitDegrees,
          );
        },
        built!.map,
        spec.volume,
        canceled,
      );
      await invoke("video_audio", mixed, { headers: { "x-job-id": id } });
    }
    if (canceled()) throw Error(uiText("Exportación cancelada"));
    onEncoding?.();
    onPhase(
      spec.mp4
        ? uiText("Codificando y verificando MP4…")
        : uiText("Finalizando secuencia…"),
    );
    const result = await invoke<VideoResult>("video_finish", { id });
    id = null;
    onJob(null);
    await invoke("output_record", {
      item: {
        exportId: result.id,
        path: result.path,
        projectId: doc.id,
        name: uiText("{0} · {1}", [doc.name, spec.mp4 ? "Vídeo" : "Secuencia"]),
        kind: spec.mp4 ? "mp4" : "frames",
        room: snapshot.source === "sequence" ? "Montaje" : "Escena",
        render: {
          ...spec,
          source: snapshot.source,
          orbitDegrees: snapshot.orbitDegrees,
        },
        projectRevision: doc.modified,
      },
    });
    return result;
  } finally {
    if (id)
      await invoke(discarded() ? "video_cancel" : "video_suspend", {
        id,
      }).catch(() => {});
    onJob(null);
    image?.dispose();
    film?.dispose();
    built?.dispose();
  }
}
