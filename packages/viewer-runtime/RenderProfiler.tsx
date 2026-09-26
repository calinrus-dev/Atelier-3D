import { useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { percentile, profileDpr, useGraphics } from "./performance";

/** Timer queries are optional. Idle demand-render gaps never count as slow frames. */
export function RenderProfiler() {
  const { gl, setDpr, invalidate } = useThree();
  const profile = useGraphics((s) => s.profile),
    until = useGraphics((s) => s.until);
  useEffect(() => {
    const limit = profile === "auto" ? 1.5 : profileDpr[profile];
    setDpr(Math.min(devicePixelRatio || 1, limit));
    invalidate();
  }, [profile, setDpr, invalidate]);
  useEffect(() => {
    if (until > performance.now()) invalidate();
  }, [until, invalidate]);
  useFrame(() => {
    if (useGraphics.getState().until > performance.now()) invalidate();
  });
  useEffect(() => {
    const context = gl.getContext() as WebGL2RenderingContext;
    const ext = context.getExtension("EXT_disjoint_timer_query_webgl2") as {
      TIME_ELAPSED_EXT: number;
      GPU_DISJOINT_EXT: number;
    } | null;
    const cpu: number[] = [],
      gpu: number[] = [],
      frames: number[] = [],
      pending: WebGLQuery[] = [];
    const render = gl.render;
    let inside = false,
      last = 0,
      published = 0,
      lastAdapt = 0,
      lastUntil = 0;
    const retain = (array: number[], value: number) => {
      array.push(value);
      if (array.length > 300) array.shift();
    };
    const wrapper: typeof gl.render = function (scene, camera) {
      if (inside || gl.xr.isPresenting) return render.call(gl, scene, camera);
      inside = true;
      const now = performance.now(),
        state = useGraphics.getState();
      if (state.until !== lastUntil) {
        cpu.length = 0;
        gpu.length = 0;
        frames.length = 0;
        last = 0;
        lastUntil = state.until;
      }
      if (last && now - last < 100) retain(frames, now - last);
      last = now;
      if (ext && context.getParameter(ext.GPU_DISJOINT_EXT)) {
        pending.splice(0).forEach((q) => context.deleteQuery(q));
        gpu.length = 0;
      }
      while (
        ext &&
        pending.length &&
        context.getQueryParameter(pending[0], context.QUERY_RESULT_AVAILABLE)
      ) {
        const q = pending.shift()!;
        retain(gpu, context.getQueryParameter(q, context.QUERY_RESULT) / 1e6);
        context.deleteQuery(q);
      }
      const query =
        ext &&
        pending.length < 6 &&
        !context.getQuery(ext.TIME_ELAPSED_EXT, context.CURRENT_QUERY)
          ? context.createQuery()
          : null;
      if (query && ext) context.beginQuery(ext.TIME_ELAPSED_EXT, query);
      try {
        render.call(gl, scene, camera);
      } finally {
        if (query && ext) {
          context.endQuery(ext.TIME_ELAPSED_EXT);
          pending.push(query);
        }
        retain(cpu, performance.now() - now);
        inside = false;
      }
      if (
        now - published > 500 ||
        (state.metrics?.measuring && state.until <= now)
      ) {
        published = now;
        const memory = (
          performance as Performance & { memory?: { usedJSHeapSize: number } }
        ).memory;
        useGraphics.setState({
          metrics: {
            samples: cpu.length,
            cpu50: percentile(cpu, 0.5),
            cpu95: percentile(cpu, 0.95),
            gpu95: percentile(gpu, 0.95),
            frame95: percentile(frames, 0.95),
            calls: gl.info.render.calls,
            triangles: gl.info.render.triangles,
            geometries: gl.info.memory.geometries,
            textures: gl.info.memory.textures,
            heapMB: memory ? memory.usedJSHeapSize / 1048576 : null,
            dpr: gl.getPixelRatio(),
            gpuTimer: !!ext,
            measuring: state.until > now,
            buildMs: state.buildMs,
          },
        });
      }
      if (
        state.profile === "auto" &&
        frames.length >= 90 &&
        now - lastAdapt > 10000
      ) {
        const cost = percentile(gpu, 0.95) ?? percentile(cpu, 0.95) ?? 0;
        if (cost > 24 && gl.getPixelRatio() > 1) {
          setDpr(Math.max(1, gl.getPixelRatio() - 0.25));
          lastAdapt = now;
          frames.length = 0;
          invalidate();
        }
      }
    };
    gl.render = wrapper;
    return () => {
      if (gl.render === wrapper) gl.render = render;
      pending.forEach((q) => context.deleteQuery(q));
    };
  }, [gl, invalidate, setDpr]);
  return null;
}
