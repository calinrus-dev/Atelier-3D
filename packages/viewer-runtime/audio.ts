import { t as uiText } from "../i18n";
import { Vector3, type Object3D } from "three";
import type { CameraState, Project } from "../document";
import { unpackMedia } from "../scene-core/media-resource";
import type { AssetCache } from "../scene-core";
import { physicalVisible } from "../scene-core/spatial-index";

/** Canonical PCM 16-bit stereo, 48 kHz. Export never depends on playback timing. */
export function wavBytes(
  left: Float32Array,
  right: Float32Array,
  sampleRate = 48000,
) {
  if (left.length !== right.length)
    throw Error(uiText("Canales de audio distintos"));
  const buffer = new ArrayBuffer(44 + left.length * 4),
    v = new DataView(buffer),
    text = (at: number, s: string) =>
      [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, buffer.byteLength - 8, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, left.length * 4, true);
  for (let i = 0; i < left.length; i++) {
    v.setInt16(
      44 + i * 4,
      Math.round(Math.max(-1, Math.min(1, left[i])) * 32767),
      true,
    );
    v.setInt16(
      46 + i * 4,
      Math.round(Math.max(-1, Math.min(1, right[i])) * 32767),
      true,
    );
  }
  return buffer;
}
export async function importAudio(bytes: ArrayBuffer) {
  if (bytes.byteLength > 30 * 1024 * 1024)
    throw Error(uiText("El audio supera 30 MB"));
  const ctx = new OfflineAudioContext(2, 48000, 48000),
    decoded = await ctx.decodeAudioData(bytes);
  if (decoded.duration > 180 || decoded.duration < 0.05)
    throw Error(uiText("El audio debe durar entre 0,05 y 180 segundos"));
  const left = decoded.getChannelData(0),
    right = decoded.getChannelData(Math.min(1, decoded.numberOfChannels - 1));
  return wavBytes(left, right, decoded.sampleRate);
}
export function stereoGains(
  eye: Vector3,
  target: Vector3,
  source: Vector3,
  reference: number,
) {
  const direction = target.clone().sub(eye).normalize(),
    right = direction.cross(new Vector3(0, 1, 0)).normalize(),
    delta = source.clone().sub(eye),
    distance = delta.length();
  const pan =
    distance > 1e-5
      ? Math.max(-1, Math.min(1, delta.dot(right) / distance))
      : 0;
  const gain = reference / Math.max(reference, distance);
  return [
    gain * Math.cos(((pan + 1) * Math.PI) / 4),
    gain * Math.sin(((pan + 1) * Math.PI) / 4),
  ] as const;
}
export async function filmAudio(
  doc: Project,
  cache: AssetCache,
  seconds: number,
  cameraAt: (t: number) => CameraState,
  objects: Map<string, Object3D>,
  volume: number,
  canceled: () => boolean,
) {
  const count = Math.round(seconds * 48000),
    left = new Float32Array(count),
    right = new Float32Array(count),
    ctx = new OfflineAudioContext(2, 48000, 48000);
  const sources = [
    ...doc.nodes
      .filter((n) => n.audio?.enabled)
      .map((n) => ({ spec: n.audio!, object: objects.get(n.id) })),
    ...(doc.film?.audio?.enabled
      ? [{ spec: doc.film.audio, object: undefined }]
      : []),
  ];
  for (const { spec, object } of sources) {
    const buffer = await ctx.decodeAudioData(
        unpackMedia(await cache.resolve(spec.asset), "audio/wav"),
      ),
      a = buffer.getChannelData(0),
      b = buffer.getChannelData(Math.min(1, buffer.numberOfChannels - 1));
    for (
      let start = Math.floor(spec.start * 48000);
      start < count;
      start += 480
    ) {
      if (canceled()) throw Error(uiText("Exportación cancelada"));
      const t = start / 48000,
        camera = cameraAt(t),
        position = object?.getWorldPosition(new Vector3());
      const gains = position
        ? stereoGains(
            new Vector3(...camera.position),
            new Vector3(...camera.target),
            position,
            spec.distance,
          )
        : [1, 1];
      const audible = !object || physicalVisible(object);
      const fade = Math.min(1, t / 0.05, (seconds - t) / 0.1);
      for (let i = start; i < Math.min(start + 480, count); i++) {
        let sourceIndex = Math.floor(
          (i / 48000 - spec.start + spec.offset) * buffer.sampleRate,
        );
        if (spec.loop) sourceIndex %= a.length;
        if (sourceIndex >= a.length || sourceIndex < 0 || !audible) continue;
        const gain = spec.volume * volume * fade;
        left[i] +=
          (position
            ? (a[sourceIndex] + b[sourceIndex]) * 0.5
            : a[sourceIndex]) *
          gains[0] *
          gain;
        right[i] +=
          (position
            ? (a[sourceIndex] + b[sourceIndex]) * 0.5
            : b[sourceIndex]) *
          gains[1] *
          gain;
      }
      if (start % 48000 === 0)
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  return new Uint8Array(wavBytes(left, right));
}
