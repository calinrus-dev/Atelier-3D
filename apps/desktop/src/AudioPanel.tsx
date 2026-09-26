import { useRef, useState } from "react";
import type { Project, SceneNode } from "../../../packages/document";
import type { AudioSource } from "../../../packages/document/audio";
import {
  packMedia,
  unpackMedia,
} from "../../../packages/scene-core/media-resource";
import type { AssetCache } from "../../../packages/scene-core";
import { importAudio } from "../../../packages/viewer-runtime/audio";
import { storeAsset } from "./backend";
import { NumberField } from "./Fields";
export function AudioPanel({
  doc,
  node,
  cache,
  commit,
}: {
  doc: Project;
  node?: SceneNode;
  cache: AssetCache;
  commit: (edit: (d: Project) => void) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const audio = node ? node.audio : doc.film?.audio;
  const change = (patch: Partial<AudioSource> | null) =>
    commit((d) => {
      const target = node
        ? d.nodes.find((n) => n.id === node.id)!
        : (d.film ??= { shots: [] });
      target.audio = patch ? { ...audio!, ...patch } : undefined;
    });
  async function load(file: File) {
    setBusy(true);
    setError("");
    try {
      const pcm = await importAudio(await file.arrayBuffer()),
        packed = packMedia(pcm, "audio/wav"),
        hash = await storeAsset(packed);
      commit((d) => {
        d.resources[hash] = {
          name: file.name.slice(0, 180),
          bytes: packed.byteLength,
        };
        const target = node
          ? d.nodes.find((n) => n.id === node.id)!
          : (d.film ??= { shots: [] });
        target.audio = {
          asset: hash,
          enabled: true,
          volume: 0.5,
          loop: true,
          distance: 2,
          start: 0,
          offset: 0,
        };
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  async function preview() {
    setBusy(true);
    setError("");
    try {
      const url = URL.createObjectURL(
        new Blob(
          [unpackMedia(await cache.resolve(audio!.asset), "audio/wav")],
          { type: "audio/wav" },
        ),
      );
      const player = new Audio(url);
      player.volume = audio!.volume;
      await player.play();
      const stop = () => {
        player.pause();
        URL.revokeObjectURL(url);
      };
      player.onended = stop;
      setTimeout(stop, 5000);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="model-metadata">
      <summary>
        {node ? "Sonido espacial" : "Pista de audio"}
        <small>{audio ? "Configurado" : "Sin pista"}</small>
      </summary>
      <input
        ref={input}
        hidden
        type="file"
        accept="audio/wav,audio/mpeg,audio/ogg,.wav,.mp3,.ogg"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void load(file);
        }}
      />
      <button disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Preparando…" : audio ? "Sustituir audio" : "Importar audio…"}
      </button>
      {audio && (
        <>
          <small>{doc.resources[audio.asset]?.name}</small>
          <label className="check">
            <input
              type="checkbox"
              checked={audio.enabled}
              onChange={(e) => change({ enabled: e.target.checked })}
            />
            Habilitado
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={audio.loop}
              onChange={(e) => change({ loop: e.target.checked })}
            />
            Repetir
          </label>
          <NumberField
            label="Volumen"
            min={0}
            max={1}
            value={audio.volume}
            onChange={(volume) => change({ volume })}
          />
          {node && (
            <NumberField
              label="Distancia de referencia"
              unit="m"
              min={0.1}
              max={100}
              value={audio.distance}
              onChange={(distance) => change({ distance })}
            />
          )}
          <NumberField
            label="Entrada en vídeo"
            unit="s"
            min={0}
            max={180}
            value={audio.start}
            onChange={(start) => change({ start })}
          />
          <NumberField
            label="Comenzar el archivo en"
            unit="s"
            min={0}
            max={180}
            value={audio.offset}
            onChange={(offset) => change({ offset })}
          />
          <div className="toolbar">
            <button disabled={busy} onClick={() => void preview()}>
              Escuchar 5 s
            </button>
            <button onClick={() => change(null)}>Retirar audio</button>
          </div>
        </>
      )}
      <small>
        {node
          ? "Se escucha al recorrer o presentar y se mezcla según la cámara al exportar vídeo."
          : "Se incorpora al vídeo cuando activas Audio en la exportación."}{" "}
        Hasta 180 s; archivo incluido en el proyecto.
      </small>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
