import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Quaternion, Vector3 } from "three";
import type { Project } from "../document";
import type { AssetCache, buildScene } from "../scene-core";
import { unpackMedia } from "../scene-core/media-resource";
import { physicalVisible } from "../scene-core/spatial-index";

export function SpatialAudio({
  doc,
  cache,
  built,
  active,
  volume = 1,
}: {
  doc: Project;
  cache: AssetCache;
  built: Awaited<ReturnType<typeof buildScene>>;
  active: boolean;
  volume?: number;
}) {
  const { camera, gl } = useThree(),
    state = useRef<{
      ctx: AudioContext;
      items: { id: string; gain: GainNode; pan: PannerNode; volume: number }[];
    } | null>(null);
  const key = JSON.stringify(
    doc.nodes.filter((n) => n.audio?.enabled).map((n) => [n.id, n.audio]),
  );
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    const ctx = new AudioContext(),
      items: { id: string; gain: GainNode; pan: PannerNode; volume: number }[] =
        [],
      sources: AudioBufferSourceNode[] = [];
    state.current = { ctx, items };
    const resume = () => {
      void ctx.resume().catch(() => {});
    };
    if (navigator.userActivation?.hasBeenActive) resume();
    gl.domElement.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    void (async () => {
      try {
        for (const node of doc.nodes) {
          const audio = node.audio;
          if (!audio?.enabled) continue;
          const buffer = await ctx.decodeAudioData(
            unpackMedia(await cache.resolve(audio.asset), "audio/wav"),
          );
          if (disposed) return;
          const source = ctx.createBufferSource(),
            pan = ctx.createPanner(),
            gain = ctx.createGain();
          source.buffer = buffer;
          source.loop = audio.loop;
          pan.panningModel = "HRTF";
          pan.distanceModel = "inverse";
          pan.refDistance = audio.distance;
          pan.maxDistance = 1000;
          gain.gain.value = audio.volume;
          source.connect(pan).connect(gain).connect(ctx.destination);
          const at = audio.loop ? audio.offset % buffer.duration : audio.offset;
          if (at < buffer.duration) source.start(ctx.currentTime + 0.02, at);
          sources.push(source);
          items.push({ id: node.id, gain, pan, volume: audio.volume });
        }
      } catch (error) {
        if (!disposed)
          console.warn("No se pudo reproducir el sonido espacial", error);
      }
    })();
    const visibility = () => {
      if (document.hidden) void ctx.suspend();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      disposed = true;
      state.current = null;
      gl.domElement.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
      document.removeEventListener("visibilitychange", visibility);
      for (const source of sources) {
        source.stop();
        source.disconnect();
      }
      for (const { pan, gain } of items) {
        pan.disconnect();
        gain.disconnect();
      }
      void ctx.close();
    };
    // Audio graph depends only on sound definitions, scene lifetime and presentation mode.
  }, [key, active, built, cache, gl]);
  useFrame(() => {
    const s = state.current;
    if (!s) return;
    const view = gl.xr.isPresenting ? gl.xr.getCamera() : camera,
      eye = view.getWorldPosition(new Vector3()),
      q = view.getWorldQuaternion(new Quaternion()),
      forward = new Vector3(0, 0, -1).applyQuaternion(q),
      up = new Vector3(0, 1, 0).applyQuaternion(q),
      listener = s.ctx.listener;
    listener.positionX.value = eye.x;
    listener.positionY.value = eye.y;
    listener.positionZ.value = eye.z;
    listener.forwardX.value = forward.x;
    listener.forwardY.value = forward.y;
    listener.forwardZ.value = forward.z;
    listener.upX.value = up.x;
    listener.upY.value = up.y;
    listener.upZ.value = up.z;
    for (const item of s.items) {
      const o = built.map.get(item.id);
      if (!o) continue;
      const p = o.getWorldPosition(new Vector3());
      item.pan.positionX.value = p.x;
      item.pan.positionY.value = p.y;
      item.pan.positionZ.value = p.z;
      item.gain.gain.setTargetAtTime(
        physicalVisible(o) ? item.volume * volume : 0,
        s.ctx.currentTime,
        0.04,
      );
    }
  });
  return null;
}
