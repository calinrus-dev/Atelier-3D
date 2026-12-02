import { useState } from "react";
import { type Publication } from "../../../../packages/export-core";
import { AssetCache } from "../../../../packages/scene-core";
import { filmDuration } from "../../../../packages/document/film";
import type { ExportResult } from "./contracts";
import type { EditorSession } from "./useEditorSession";

type Input = Pick<EditorSession, "doc">;

export function useExportSettings(props: Input) {
  const { doc } = props;
  const [publishScenarios, setPublishScenarios] = useState(false);
  const [commercialProject, setCommercialProject] = useState<string>();
  const [studioName, setStudioName] = useState("");
  const publishCommercial = !!doc && commercialProject === doc.id;
  const setPublishCommercial = (enabled: boolean) =>
    setCommercialProject(enabled ? doc?.id : undefined);
  const [publishAR, setPublishAR] = useState(false);
  const [presentation, setPresentation] = useState<Publication | null>(null);
  const [presentationCache, setPresentationCache] = useState<AssetCache | null>(
    null,
  );
  const [preview, setPreview] = useState("");
  const [externalPreview, setExternalPreview] = useState(false);
  const [output, setOutput] = useState<ExportResult | null>(null);
  const [duration, setDuration] = useState(5);
  const [videoSource, setVideoSource] = useState<"orbit" | "sequence">("orbit");
  const [videoQuality, setVideoQuality] = useState("balanced");
  const videoSeconds =
    videoSource === "sequence"
      ? filmDuration(doc?.film?.shots ?? [])
      : duration;
  const [orbitDegrees, setOrbitDegrees] = useState(90);
  const [fps, setFps] = useState(30);
  const [resolution, setResolution] = useState("1280x720");
  const [transparent, setTransparent] = useState(false);
  const [encoder, setEncoder] = useState("");
  return {
    publishScenarios,
    publishCommercial,
    setPublishCommercial,
    studioName,
    setStudioName,
    setPublishScenarios,
    publishAR,
    setPublishAR,
    presentation,
    setPresentation,
    presentationCache,
    setPresentationCache,
    preview,
    setPreview,
    externalPreview,
    setExternalPreview,
    output,
    setOutput,
    setDuration,
    videoSource,
    setVideoSource,
    videoQuality,
    setVideoQuality,
    videoSeconds,
    orbitDegrees,
    setOrbitDegrees,
    fps,
    setFps,
    resolution,
    setResolution,
    transparent,
    setTransparent,
    encoder,
    setEncoder,
  };
}
export type ExportSettings = ReturnType<typeof useExportSettings>;
