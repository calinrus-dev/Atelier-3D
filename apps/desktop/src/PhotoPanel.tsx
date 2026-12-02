import { useEditor } from "./store";
import { setPhotoSampling } from "../../../packages/document";
import { VulkanPhotoControl } from "./VulkanPhotoControl";
import { t as uiText } from "../../../packages/i18n";
import { useEffect, useRef, useState } from "react";
import type { Project } from "../../../packages/document";
import { AssetCache, buildScene } from "../../../packages/scene-core";
import type {
  PhotoProgress,
  PhotoRenderer,
} from "../../../packages/viewer-runtime/photo";
import { invoke, native, saveOutput } from "./backend";

export function PhotoPanel({
  document: source,
  cache,
}: {
  document: Project;
  cache: AssetCache;
}) {
  const [filterStrength, setFilterStrength] = useState(0);
  const [frozen] = useState(() => structuredClone(source));
  const [guiding, setGuiding] = useState(source.photoSampling ?? "off");
  const [resolution, setResolution] = useState("1280x720"),
    [seconds, setSeconds] = useState(10);
  const [busy, setBusy] = useState(false),
    [samples, setSamples] = useState(0);
  const [progress, setProgress] = useState<PhotoProgress | null>(null),
    [message, setMessage] = useState("");
  const host = useRef<HTMLDivElement>(null),
    photo = useRef<PhotoRenderer | null>(null);
  const releaseScene = useRef<(() => void) | null>(null),
    controller = useRef<AbortController | null>(null);
  const mounted = useRef(true),
    running = useRef(false);
  const release = () => {
    photo.current?.dispose();
    photo.current = null;
    releaseScene.current?.();
    releaseScene.current = null;
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      if (!running.current) release();
    };
  }, []);
  const refine = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    const abort = new AbortController();
    controller.current = abort;
    const update = (p: PhotoProgress) => {
      if (mounted.current) {
        setProgress(p);
        setSamples(p.samples);
      }
    };
    try {
      if (!photo.current) {
        setProgress({ stage: "prepare", samples: 0, seconds: 0, fraction: 0 });
        const { PhotoRenderer } =
          await import("../../../packages/viewer-runtime/photo");
        abort.signal.throwIfAborted();
        const built = await buildScene(frozen, cache);
        releaseScene.current = built.dispose;
        abort.signal.throwIfAborted();
        const [width, height] = resolution.split("x").map(Number);
        photo.current = new PhotoRenderer(
          built.group,
          frozen.camera,
          { width, height, bounces: 8, textureSize: 1024, guiding },
          frozen.lighting,
        );
        host.current?.replaceChildren(photo.current.renderer.domElement);
        await photo.current.prepare(abort.signal, update);
      }
      if (!abort.signal.aborted)
        await photo.current.refine(seconds, abort.signal, update);
      if (mounted.current)
        setMessage(
          abort.signal.aborted
            ? uiText(
                "Captura pausada. Puedes continuar o guardar las muestras completas.",
              )
            : uiText(
                "Captura preparada. Puedes continuar refinando o guardar la foto.",
              ),
        );
    } catch (error) {
      if (mounted.current) {
        setProgress(null);
        setSamples(0);
        setMessage(
          abort.signal.aborted
            ? uiText("Preparación cancelada. Puedes iniciar una nueva captura.")
            : String(error),
        );
      }
      release();
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
      else release();
    }
  };
  const save = async () => {
    if (!photo.current || busy) return;
    running.current = true;
    setBusy(true);
    try {
      const original = await photo.current.png();
      const png =
        filterStrength > 0
          ? await invoke<ArrayBuffer>("vulkan_photo_filter", original, {
              headers: { "x-atelier-strength": String(filterStrength) },
            })
          : original;
      const result = await saveOutput("png", png);
      if (native)
        await invoke("output_record", {
          item: {
            exportId: result.id,
            path: result.path,
            projectId: frozen.id,
            name: uiText("{0} · Foto HD", [frozen.name]),
            kind: "png",
            room: "Captura de cámara",
            render: {
              engine: "path-tracing",
              ...(filterStrength > 0
                ? { postprocess: "Vulkan bilateral", filterStrength }
                : {}),
              samples: Math.floor(photo.current.samples),
              ...photo.current.options,
              ...(photo.current.options.guiding === "radiance-cache"
                ? { guideCache: { ...photo.current.guidingStats } }
                : {}),
            },
            projectRevision: frozen.modified,
          },
        });
      if (mounted.current)
        setMessage(
          uiText("Foto PNG guardada en el historial de exportaciones."),
        );
    } catch (error) {
      if (mounted.current) setMessage(String(error));
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
      else release();
    }
  };
  return (
    <div className="photo-panel">
      <div className="row">
        <label>
          {uiText("Resolución")}
          <select
            aria-label={uiText("Resolución")}
            value={resolution}
            disabled={busy}
            onChange={(e) => {
              const next = e.target.value;
              try {
                if (photo.current) {
                  const [width, height] = next.split("x").map(Number);
                  photo.current.setResolution(width, height);
                  setSamples(0);
                  setProgress(null);
                  setMessage(
                    uiText(
                      "Resolución cambiada. La escena está preparada para acumular nuevas muestras.",
                    ),
                  );
                }
                setResolution(next);
              } catch (error) {
                setMessage(String(error));
              }
            }}
          >
            <option value="640x360">{uiText("Borrador · 640 × 360")}</option>
            <option value="1280x720">{uiText("1280 × 720")}</option>
            <option value="1920x1080">{uiText("1920 × 1080")}</option>
            <option value="2560x1440">{uiText("2560 × 1440")}</option>
            <option value="1080x1080">{uiText("1080 × 1080")}</option>
          </select>
        </label>
        <label>
          {uiText("Acumular durante")}
          <select
            aria-label={uiText("Acumular durante")}
            value={seconds}
            disabled={busy}
            onChange={(e) => setSeconds(Number(e.target.value))}
          >
            <option value={5}>{uiText("5 segundos")}</option>
            <option value={10}>{uiText("10 segundos")}</option>
            <option value={30}>{uiText("30 segundos")}</option>
            <option value={60}>{uiText("60 segundos")}</option>
          </select>
        </label>
      </div>
      <div
        className="photo-preview"
        ref={host}
        aria-label={uiText("Previsualización de foto HD")}
      />
      <label>
        {uiText("Muestreo de luz")}
        <select
          aria-label={uiText("Muestreo de luz")}
          value={guiding}
          disabled={busy || !!photo.current}
          onChange={(e) => {
            const method =
              e.target.value === "radiance-cache" ? "radiance-cache" : "off";
            const editor = useEditor.getState();
            if (editor.document?.id === source.id)
              editor.commit((d) => setPhotoSampling(d, method));
            setGuiding(method);
          }}
        >
          <option value="off">{uiText("Estándar")}</option>
          <option value="radiance-cache">
            {uiText("Cascadas de radiancia · experimental")}
          </option>
        </select>
      </label>
      {progress && (
        <div className="photo-progress">
          <span>
            {progress.stage === "prepare"
              ? uiText("Preparando escena y GPU")
              : uiText("Acumulando luz")}{" "}
            · {Math.floor(samples)} {uiText("muestras ·")}{" "}
            {progress.seconds.toFixed(1)} s
          </span>
          <progress
            max={1}
            value={progress.fraction}
            aria-label={uiText("Progreso de captura")}
          />
        </div>
      )}
      <p className="field-help">
        {uiText(
          "La foto usa la cámara y el estado al abrir este panel. El tiempo de preparación y el ruido final dependen de la escena y la GPU. Puedes añadir muestras sin empezar de nuevo.",
        )}
      </p>
      {message && <p role="status">{message}</p>}
      {!!photo.current?.warnings.length && (
        <details>
          <summary>{uiText("Adaptaciones de materiales")}</summary>
          {[...new Set(photo.current.warnings)].map((w) => (
            <p key={w}>{w}</p>
          ))}
        </details>
      )}
      <VulkanPhotoControl
        strength={filterStrength}
        setStrength={setFilterStrength}
        busy={busy}
      />
      <div className="photo-actions">
        <button
          disabled={busy}
          onClick={() => {
            release();
            host.current?.replaceChildren();
            setSamples(0);
            setProgress(null);
            setMessage("");
          }}
        >
          {uiText("Nueva captura")}
        </button>
        {busy ? (
          <button onClick={() => controller.current?.abort()}>
            {uiText("Pausar")}
          </button>
        ) : (
          <button className="primary" onClick={() => void refine()}>
            {samples >= 1
              ? uiText("Continuar refinando")
              : uiText("Capturar foto HD")}
          </button>
        )}
        <button
          disabled={busy || samples < 1 || !photo.current}
          onClick={() => void save()}
        >
          {uiText("Guardar PNG")}
        </button>
      </div>
    </div>
  );
}
