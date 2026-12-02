import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { native, invoke } from "../../backend";
import { VideoProgress } from "../../VideoProgress";
import { TechnicalExportPanel } from "../../TechnicalExportPanel";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { WorkspaceVideo } from "../useWorkspaceVideo";
import type { Feedback } from "../useFeedback";
import type { WebExport } from "../useWebExport";
import type { Selection } from "../useSelection";
import type { OutputCommands } from "../useOutputCommands";
import type { EditorSession } from "../useEditorSession";
import type { ExportSettings } from "../useExportSettings";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<WorkspaceVideo, "videoActive" | "exportVideo" | "enqueueVideo"> &
  Pick<Feedback, "busy" | "run" | "setNotice"> &
  Pick<WebExport, "exportWeb"> &
  Pick<Selection, "selected"> &
  Pick<OutputCommands, "exportSelection" | "exportImage"> &
  Pick<EditorSession, "doc" | "state"> &
  Pick<
    ExportSettings,
    | "publishScenarios"
    | "publishCommercial"
    | "setPublishCommercial"
    | "studioName"
    | "setStudioName"
    | "setPublishScenarios"
    | "publishAR"
    | "setPublishAR"
    | "resolution"
    | "setResolution"
    | "transparent"
    | "setTransparent"
    | "videoSource"
    | "setVideoSource"
    | "videoSeconds"
    | "setDuration"
    | "fps"
    | "setFps"
    | "orbitDegrees"
    | "setOrbitDegrees"
    | "videoQuality"
    | "setVideoQuality"
    | "encoder"
    | "setEncoder"
    | "output"
  >;

export function ExportDialog(props: Input) {
  const {
    dialog,
    setDialog,
    videoActive,
    exportVideo,
    enqueueVideo,
    busy,
    run,
    setNotice,
    exportWeb,
    selected,
    exportSelection,
    exportImage,
    doc,
    state,
    publishScenarios,
    publishCommercial,
    setPublishCommercial,
    studioName,
    setStudioName,
    setPublishScenarios,
    publishAR,
    setPublishAR,
    resolution,
    setResolution,
    transparent,
    setTransparent,
    videoSource,
    setVideoSource,
    videoSeconds,
    setDuration,
    fps,
    setFps,
    orbitDegrees,
    setOrbitDegrees,
    videoQuality,
    setVideoQuality,
    encoder,
    setEncoder,
    output,
  } = props;
  return (
    <DialogBox
      title={uiText("Exportar proyecto")}
      description={uiText(
        "Cada salida genera archivos reales en la carpeta local de exportaciones.",
      )}
      open={dialog === "export"}
      onClose={() => {
        if (!videoActive) setDialog(null);
      }}
    >
      <button disabled={videoActive} onClick={() => setDialog("outputs")}>
        {uiText("Historial de exportaciones…")}
      </button>
      <button
        disabled={videoActive || !native}
        onClick={() => setDialog("video-jobs")}
      >
        {uiText("Exportaciones pendientes…")}
      </button>
      <div className="export-grid">
        <button
          disabled={!native || !!busy}
          onClick={() =>
            void run(uiText("Guardando trabajo…"), () => enqueueVideo(true))
          }
        >
          <strong>{uiText("Añadir vídeo a la cola")}</strong>
          <small>{uiText("Guardar los ajustes y exportarlo después")}</small>
        </button>
        {doc && <TechnicalExportPanel doc={doc} />}
        <button disabled={!!busy} onClick={() => setDialog("photo")}>
          <strong>{uiText("Foto HD")}</strong>
          <small>
            {uiText("Luz indirecta y reflejos · captura progresiva local")}
          </small>
        </button>
        <button disabled={!!busy} onClick={() => setDialog("published-link")}>
          <strong>{uiText("Enlace publicado y QR")}</strong>
          <small>
            {uiText("Abrir una publicación desde otro dispositivo")}
          </small>
        </button>
        <button disabled={!!busy} onClick={() => setDialog("budget")}>
          <strong>{uiText("Presupuesto PDF")}</strong>
          <small>{uiText("Piezas, superficies, precios y vista actual")}</small>
        </button>
        <button
          disabled={!!busy}
          onClick={() =>
            void run(uiText("Ensamblando publicación…"), exportWeb)
          }
        >
          <strong>{uiText("Configurador web ↗")}</strong>
          <small>{uiText("Visor interactivo para alojar en una web")}</small>
        </button>
        <button
          disabled={!!busy || !selected}
          onClick={() =>
            void run(uiText("Exportando selección…"), exportSelection)
          }
        >
          <strong>{uiText("Selección GLB")}</strong>
          <small>{uiText("Solo la pieza y sus dependencias")}</small>
        </button>
        <button
          disabled={!!busy || !native}
          onClick={() =>
            void run(uiText("Empaquetando proyecto…"), async () => {
              const path = await invoke<string | null>("portable_save", {
                document: doc,
              });
              if (path)
                setNotice(uiText("Proyecto portable guardado: {0}", [path]));
            })
          }
        >
          <strong>{uiText("Proyecto portable")}</strong>
          <small>{uiText("Documento editable y recursos")}</small>
        </button>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={publishScenarios || publishCommercial}
          disabled={!!busy || publishCommercial || !doc?.snapshots.length}
          onChange={(e) => setPublishScenarios(e.target.checked)}
        />
        {uiText("Incluir los escenarios guardados en la publicación web")}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={publishCommercial}
          disabled={!!busy || !doc?.snapshots.length}
          onChange={(e) => setPublishCommercial(e.target.checked)}
        />
        {uiText("Publicar propuestas con precios")}
      </label>
      {publishCommercial && (
        <label>
          {uiText("Nombre del estudio")}
          <input
            value={studioName}
            maxLength={100}
            disabled={!!busy}
            onChange={(e) => setStudioName(e.target.value)}
          />
        </label>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={publishAR}
          disabled={!!busy}
          onChange={(e) => setPublishAR(e.target.checked)}
        />
        {uiText(
          "Preparar piezas de suelo para AR · GLB y USDZ, hasta 20 piezas",
        )}
      </label>
      <div className="row">
        <label>
          {uiText("Resolución")}
          <select
            value={resolution}
            aria-label={uiText("Resolución")}
            disabled={videoActive}
            onChange={(e) => setResolution(e.target.value)}
          >
            <option value="1280x720">{uiText("1280 × 720 · 16:9")}</option>
            <option value="1920x1080">{uiText("1920 × 1080 · 16:9")}</option>
            <option value="720x1280">{uiText("720 × 1280 · 9:16")}</option>
            <option value="1080x1080">{uiText("1080 × 1080 · 1:1")}</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={transparent}
            onChange={(e) => setTransparent(e.target.checked)}
          />
          {uiText("PNG transparente")}
        </label>
        <button
          disabled={!!busy}
          onClick={() => void run(uiText("Renderizando PNG…"), exportImage)}
        >
          {uiText("Exportar PNG")}
        </button>
      </div>
      <hr />
      <h3>{uiText("Vídeo")}</h3>
      <div className="row">
        <label>
          {uiText("Contenido")}
          <select
            aria-label={uiText("Contenido del vídeo")}
            value={videoSource}
            disabled={videoActive}
            onChange={(e) =>
              setVideoSource(e.target.value as "orbit" | "sequence")
            }
          >
            <option value="orbit">{uiText("Órbita rápida")}</option>
            <option value="sequence">{uiText("Secuencia de planos")}</option>
          </select>
        </label>
        <button disabled={videoActive} onClick={() => setDialog("film")}>
          {uiText("Editar secuencia…")}
        </button>
      </div>
      <p>
        {videoSource === "sequence"
          ? uiText(
              "Se renderizarán los planos activos, en su orden, con las cámaras y transiciones de la previsualización.",
            )
          : uiText(
              "Usa un arco de 90° para mantener visible el interior, o 360° para productos.",
            )}{" "}
        {uiText("Mantén esta ventana abierta hasta terminar.")}
      </p>
      <div className="row">
        <label>
          {uiText("Duración (s)")}
          <input
            type="number"
            min="1"
            max="180"
            value={videoSeconds}
            disabled={videoActive || videoSource === "sequence"}
            onChange={(e) => setDuration(Number(e.target.value))}
          />
        </label>
        <label>
          FPS
          <select
            value={fps}
            aria-label="FPS"
            disabled={videoActive}
            onChange={(e) => setFps(Number(e.target.value))}
          >
            {[24, 25, 30, 60].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <span>
          {Math.max(1, Math.round(videoSeconds * fps))} {uiText("fotogramas")}
        </span>
        <label>
          {uiText("Arco")}
          <select
            aria-label={uiText("Arco de cámara")}
            value={orbitDegrees}
            disabled={videoActive || videoSource === "sequence"}
            onChange={(e) => setOrbitDegrees(Number(e.target.value))}
          >
            <option value="90">{uiText("90° · Interior")}</option>
            <option value="180">180°</option>
            <option value="360">{uiText("360° · Producto")}</option>
          </select>
        </label>
      </div>
      <label>
        {uiText("Calidad MP4")}
        <select
          aria-label={uiText("Calidad MP4")}
          value={videoQuality}
          disabled={videoActive}
          onChange={(e) => setVideoQuality(e.target.value)}
        >
          <option value="draft">
            {uiText("Borrador · codificación rápida")}
          </option>
          <option value="balanced">{uiText("Equilibrada")}</option>
          <option value="high">
            {uiText("Alta · archivo mayor y codificación lenta")}
          </option>
        </select>
      </label>
      {doc && (
        <fieldset disabled={videoActive}>
          <label className="check">
            <input
              type="checkbox"
              checked={doc.film?.soundtrack ?? false}
              onChange={(e) =>
                state.commit((d) => {
                  d.film = {
                    shots: [],
                    ...d.film,
                    soundtrack: e.target.checked,
                  };
                })
              }
            />
            {uiText("Audio en MP4 · pistas y sonido espacial")}
          </label>
          {doc.film?.soundtrack && (
            <label>
              {uiText("Volumen ·")} {Math.round((doc.film.volume ?? 0.3) * 100)}
              %
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                value={doc.film.volume ?? 0.3}
                onChange={(e) =>
                  state.commit((d) => {
                    d.film = {
                      shots: [],
                      ...d.film,
                      volume: Number(e.target.value),
                    };
                  })
                }
              />
            </label>
          )}
          <small>
            {uiText(
              "Mezcla la pista del montaje y los emisores de la escena según la posición de la cámara. Si no hay pistas, se usa el ambiente integrado.",
            )}
          </small>
        </fieldset>
      )}
      <small className="encoder-state">
        {encoder || uiText("Comprobando encoder…")}
      </small>
      <div className="row">
        <button
          disabled={
            !!busy ||
            !Number.isFinite(videoSeconds) ||
            videoSeconds <= 0 ||
            videoSeconds > 180
          }
          onClick={() =>
            void run(uiText("Renderizando fotogramas…"), () =>
              exportVideo(false),
            )
          }
        >
          {uiText("Secuencia PNG")}
        </button>
        <button
          className="primary"
          disabled={
            !!busy ||
            !Number.isFinite(videoSeconds) ||
            videoSeconds <= 0 ||
            videoSeconds > 180
          }
          onClick={() =>
            void run(uiText("Renderizando vídeo…"), () => exportVideo(true))
          }
        >
          {uiText("Exportar MP4")}
        </button>
        {native && (
          <button
            disabled={!!busy}
            onClick={() =>
              void run(uiText("Comprobando FFmpeg…"), async () => {
                const r = await invoke<{ version: string }>("encoder_choose");
                setEncoder(r.version);
              })
            }
          >
            {uiText("Elegir FFmpeg")}
          </button>
        )}
        {native && (
          <button
            disabled={!!busy}
            onClick={() =>
              void run(
                uiText("Comprobando codificador de Windows…"),
                async () => {
                  const r = await invoke<{ version: string }>("encoder_native");
                  setEncoder(r.version);
                },
              )
            }
          >
            {uiText("Usar codificador integrado")}
          </button>
        )}
      </div>
      <VideoProgress />
      {output && (
        <div className="output-result">
          <strong>{uiText("Archivo generado")}</strong>
          <p>{output.path}</p>
          {native && (
            <button onClick={() => void invoke("reveal_exports")}>
              {uiText("Abrir carpeta de exportaciones")}
            </button>
          )}
        </div>
      )}
    </DialogBox>
  );
}
