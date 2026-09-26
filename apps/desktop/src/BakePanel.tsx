import { t as uiText } from "../../../packages/i18n";
import { useEffect, useRef, useState } from "react";
import type { Project } from "../../../packages/document";
import { bakeInput, bakeRevision } from "../../../packages/document/bake";
import type { AssetCache } from "../../../packages/scene-core";
import type {
  BakeProgress,
  BakeQuality,
} from "../../../packages/viewer-runtime/lightmap-bake";
import { storeAsset } from "./backend";

export function BakePanel({
  doc,
  cache,
  commit,
}: {
  doc: Project;
  cache: AssetCache;
  commit: (f: (d: Project) => void) => void;
}) {
  const [quality, setQuality] = useState<BakeQuality>("balanced"),
    [progress, setProgress] = useState<BakeProgress | null>(null),
    [message, setMessage] = useState(""),
    [valid, setValid] = useState(false);
  const abort = useRef<AbortController | null>(null),
    mounted = useRef(true),
    latest = useRef(doc);
  latest.current = doc;
  const input = bakeInput(doc);
  useEffect(() => {
    let cancelled = false;
    void bakeRevision(doc).then((hash) => {
      if (!cancelled) setValid(hash === doc.bake?.revision);
    });
    return () => {
      cancelled = true;
    };
  }, [input, doc.bake?.revision]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current?.abort();
    };
  }, []);
  async function calculate() {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setMessage("");
    setProgress({ phase: "Preparar escena", fraction: 0 });
    const frozen = structuredClone(latest.current);
    try {
      const { bakeLighting } =
        await import("../../../packages/viewer-runtime/lightmap-bake");
      const result = await bakeLighting(
        frozen,
        cache,
        quality,
        controller.signal,
        (p) => {
          if (mounted.current) setProgress(p);
        },
      );
      if (controller.signal.aborted) return;
      if (result.metadata.revision !== (await bakeRevision(latest.current)))
        throw Error(
          uiText(
            "La escena ha cambiado durante el cálculo. Vuelve a calcular con la distribución actual.",
          ),
        );
      const hash = await storeAsset(result.bytes);
      if (controller.signal.aborted) return;
      commit((d) => {
        if (bakeInput(d) !== bakeInput(frozen))
          throw Error(
            uiText("La escena cambió antes de guardar la iluminación."),
          );
        d.resources[hash] = {
          name: uiText("Iluminación indirecta.glb"),
          bytes: result.bytes.byteLength,
        };
        d.bake = { ...result.metadata, asset: hash };
      });
      if (mounted.current)
        setMessage(
          [
            `Calculadas ${result.metadata.meshCount} superficies.`,
            ...result.warnings,
          ].join(" "),
        );
    } catch (e) {
      if (mounted.current)
        setMessage(
          controller.signal.aborted
            ? uiText("Cálculo cancelado; se conserva el resultado anterior.")
            : String(e),
        );
    } finally {
      abort.current = null;
      if (mounted.current) setProgress(null);
    }
  }
  return (
    <details className="architecture-panel">
      <summary>
        {uiText("Luz indirecta")}{" "}
        <small>
          {doc.bake
            ? valid
              ? uiText("Calculada")
              : uiText("Necesita actualizar")
            : uiText("Sin calcular")}
        </small>
      </summary>
      <p>
        {uiText(
          "Calcula y guarda los rebotes de luz de las superficies estáticas. Cambiar la distribución, los materiales o las luces requiere recalcular.",
        )}
      </p>
      <label>
        {uiText("Calidad")}
        <select
          value={quality}
          disabled={!!progress}
          onChange={(e) => setQuality(e.target.value as BakeQuality)}
        >
          <option value="draft">{uiText("Borrador · 256 px")}</option>
          <option value="balanced">{uiText("Equilibrada · 512 px")}</option>
          <option value="high">{uiText("Alta · 1024 px")}</option>
        </select>
      </label>
      {doc.bake && (
        <small>
          {doc.bake.meshCount} {uiText("superficies ·")} {doc.bake.resolution}{" "}
          {uiText("px ·")} {doc.bake.bounces} {uiText("rebotes ·")}{" "}
          {Math.round(doc.bake.seconds)} s
        </small>
      )}
      {progress ? (
        <>
          <label aria-live="polite">
            {progress.phase}
            <progress max={1} value={progress.fraction} />
          </label>
          <button onClick={() => abort.current?.abort()}>
            {uiText("Cancelar cálculo")}
          </button>
        </>
      ) : (
        <div className="inspector-actions">
          <button className="primary" onClick={() => void calculate()}>
            {doc.bake ? uiText("Recalcular") : uiText("Calcular iluminación")}
          </button>
          {doc.bake && (
            <button
              onClick={() =>
                commit((d) => {
                  delete d.bake;
                })
              }
            >
              {uiText("Retirar cálculo")}
            </button>
          )}
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
