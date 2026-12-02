import { t as uiText } from "../../../packages/i18n";
import { useRef, useState } from "react";
import type { Project } from "../../../packages/document";
import { environments } from "../../../packages/document/environment";
import { packMedia } from "../../../packages/scene-core/media-resource";
import { parseEnvironment } from "../../../packages/scene-core/environment-texture";
import { storeAsset } from "./backend";
import { NumberField } from "./Fields";
export function EnvironmentTexturePanel({
  doc,
  commit,
}: {
  doc: Project;
  commit: (f: (d: Project) => void) => void;
}) {
  const file = useRef<HTMLInputElement>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const env = doc.lighting?.environment;
  const change = (patch: Partial<NonNullable<typeof env>>) =>
    commit((d) => {
      d.lighting ??= { background: "auto", exposure: 0.9 };
      d.lighting.environment = {
        ...(d.lighting.environment ?? environments.studio),
        ...patch,
      };
    });
  async function importFile(f: File) {
    setBusy(true);
    setError("");
    try {
      if (f.size > 50 * 1024 * 1024) throw Error(uiText("Límite: 50 MB"));
      const bytes = await f.arrayBuffer(),
        texture = parseEnvironment(bytes);
      texture.dispose();
      const packed = packMedia(bytes, "image/vnd.radiance"),
        hash = await storeAsset(packed);
      commit((d) => {
        d.resources[hash] = {
          name: f.name.slice(0, 180),
          bytes: packed.byteLength,
        };
        d.lighting ??= { background: "auto", exposure: 0.9 };
        d.lighting.environment = {
          ...(d.lighting.environment ?? environments.studio),
          hdrAsset: hash,
          hdrIntensity: 1,
          hdrRotation: 0,
          sunIntensity: d.lighting.solarStudy ? d.lighting.environment?.sunIntensity ?? 0 : 0,
        };
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }
  return (
    <details className="architecture-panel">
      <summary>
        {uiText("Entorno HDR")}{" "}
        <small>{env?.hdrAsset ? uiText("Importado") : uiText("Estudio")}</small>
      </summary>
      <input
        ref={file}
        type="file"
        accept=".hdr"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importFile(f);
        }}
      />
      <button disabled={busy} onClick={() => file.current?.click()}>
        {busy
          ? uiText("Preparando entorno…")
          : env?.hdrAsset
            ? uiText("Sustituir entorno HDR")
            : uiText("Importar entorno HDR")}
      </button>
      {env?.hdrAsset && (
        <>
          <small>{doc.resources[env.hdrAsset]?.name}</small>
          <NumberField
            label={uiText("Intensidad HDR")}
            min={0}
            max={10}
            value={env.hdrIntensity ?? 1}
            onChange={(hdrIntensity) => change({ hdrIntensity })}
          />
          <NumberField
            label={uiText("Rotación HDR")}
            unit="°"
            min={-180}
            max={180}
            value={env.hdrRotation ?? 0}
            onChange={(hdrRotation) => change({ hdrRotation })}
          />
          <button onClick={() => change({ hdrAsset: undefined })}>
            {uiText("Usar entorno de estudio")}
          </button>
        </>
      )}
      <small>
        {uiText(
          "Panorámica equirectangular .hdr, hasta 8 MP. Se incorpora al proyecto y a la publicación.",
        )}
      </small>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
