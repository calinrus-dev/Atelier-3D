import { t as uiText } from "../i18n";
import { useRef, useState } from "react";
import { descendants, type Project } from "../document";
import { AssetCache } from "../scene-core";
import {
  LIVE_FINISHES,
  applyLiveFinish,
  editableFurnitureId,
  nudgeNodeLive,
  rotateNodeLive,
  type LiveEditAction,
} from "../scene-core/live-edit";
import { Viewport, type BuiltScene, type ViewMode } from "./Viewport";
import { furnitureSelection, containingRoom } from "../document/organization";
import { ScenarioCompare } from "./ScenarioCompare";
import { ARPanel } from "./ARPanel";
import type { ARModel } from "../export-core/ar";
import type { CameraJump, SavedView } from "./PlanNavigator";
import { scenarioDocument } from "../document/scenarios";
import { chooseQuote, type ClientOffer } from "../document/client-choice";
export function Configurator({
  scene,
  cache,
  title,
  onOpenXRBrowser,
  ar,
  offer,
}: {
  scene: Project;
  cache: AssetCache;
  title: string;
  onOpenXRBrowser?: () => void;
  ar?: ARModel[];
  offer?: ClientOffer;
}) {
  const [doc, setDoc] = useState(scene);
  const [liveEdits, setLiveEdits] = useState(0);
  const [liveError, setLiveError] = useState("");
  const builtRef = useRef<BuiltScene | null>(null);
  const [quotedId, setQuotedId] = useState("");
  const [readyQuote, setReadyQuote] = useState("");
  const quote = offer?.quotes.find((q) => q.scenarioId === quotedId);
  const selectQuote = (id: string) => {
    const snapshot = scene.snapshots.find((s) => s.id === id);
    const next = snapshot ? scenarioDocument(scene, snapshot) : scene;
    setDoc(next);
    setQuotedId(id);
    setReadyQuote("");
    setSelected(null);
    setComparing(false);
    setActiveView(null);
    setJump(undefined);
    setView(next.camera.projection === "orthographic" ? "plan" : "scene");
    setReset((v) => v + 1);
  };
  const downloadChoice = () => {
    if (!offer || !quote || readyQuote !== quote.scenarioId) return;
    const blob = new Blob(
      [JSON.stringify(chooseQuote(offer, quote), null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `atelier-eleccion-${offer.revision.slice(0, 12)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const [comparing, setComparing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [jump, setJump] = useState<CameraJump>();
  const [activeView, setActiveView] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [view, setView] = useState<ViewMode>(
    scene.camera.projection === "orthographic" ? "plan" : "scene",
  );
  const products = doc.nodes.filter((n) => n.catalogId);
  const views = (doc.views ?? []).filter((v) => v.published);
  const goToView = (v: SavedView) => {
    setComparing(false);
    setSelected(null);
    setView(v.mode);
    setActiveView(v.id);
    setJump({
      id: crypto.randomUUID(),
      camera: v.camera,
    });
  };
  const options = quote ? [] : doc.options.filter((o) => o.published);
  const editableId =
    !quote && selected ? editableFurnitureId(doc, selected) : null;
  const handleLiveEdit = (action: LiveEditAction) => {
    const map = builtRef.current?.map;
    if (!map) return;
    try {
      setDoc((current) => {
        if (action.kind === "rotate")
          return rotateNodeLive(current, action.nodeId, action.deltaDegrees, map);
        if (action.kind === "nudge")
          return nudgeNodeLive(current, action.nodeId, action.dx, action.dz, map);
        if (action.kind === "finish")
          return applyLiveFinish(current, action.nodeId, action.finishId, map);
        return current;
      });
      setLiveEdits((n) => n + 1);
      setLiveError("");
    } catch (error) {
      setLiveError(error instanceof Error ? error.message : String(error));
    }
  };
  const resetLiveEdits = () => {
    setDoc(scene);
    setLiveEdits(0);
    setLiveError("");
    setReset((v) => v + 1);
  };
  const selectedIds = selected
    ? descendants(doc.nodes, selected)
    : new Set<string>();
  const selectedOptions = options.filter(
    (o) =>
      selectedIds.has(o.nodeId) ||
      o.values.some((v) =>
        [...(v.showNodes ?? []), ...(v.hideNodes ?? [])].includes(
          selected ?? "",
        ),
      ),
  );
  return (
    <div className="configurator">
      <div className="presentation-scene">
        {comparing ? (
          <ScenarioCompare document={doc} cache={cache} />
        ) : (
          <>
            <Viewport
              key={reset}
              cameraJump={jump}
              camera={jump?.camera}
              activeViewId={activeView}
              onTourView={goToView}
              document={doc}
              onReady={(built) => {
                builtRef.current = built;
                setReadyQuote(quotedId);
              }}
              onVariant={
                quote
                  ? undefined
                  : (id, value) =>
                      setDoc((d) => ({
                        ...d,
                        selections: { ...d.selections, [id]: value },
                      }))
              }
              onLiveEdit={quote ? undefined : handleLiveEdit}
              onOpenXRBrowser={onOpenXRBrowser}
              cache={cache}
              selected={selected}
              onSelect={(id) => setSelected(furnitureSelection(doc.nodes, id))}
              viewMode={view}
              onViewMode={setView}
              roomId={containingRoom(doc.nodes, selected)?.id}
            />
            {(selectedOptions.length > 0 || editableId) && (
              <div className="floating-variants">
                <button
                  className="variant-close"
                  aria-label={uiText("Cerrar variantes de la pieza")}
                  onClick={() => setSelected(null)}
                >
                  ×
                </button>
                <strong>
                  {doc.nodes.find((n) => n.id === selected)?.name}
                </strong>
                {selectedOptions.map((o) => (
                  <fieldset key={o.id}>
                    <legend>{o.label}</legend>
                    <div className="swatches">
                      {o.values.map((v) => (
                        <button
                          key={v.id}
                          aria-pressed={
                            (doc.selections[o.id] ?? o.initial) === v.id
                          }
                          onClick={() =>
                            setDoc((d) => ({
                              ...d,
                              selections: { ...d.selections, [o.id]: v.id },
                            }))
                          }
                        >
                          {v.color && <span style={{ background: v.color }} />}
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
                {editableId && (
                  <>
                    <fieldset>
                      <legend>{uiText("Ajuste en vivo")}</legend>
                      <div className="live-edit-row">
                        {[-45, -15, 15, 45].map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() =>
                              handleLiveEdit({
                                kind: "rotate",
                                nodeId: editableId,
                                deltaDegrees: deg,
                              })
                            }
                          >
                            {deg > 0 ? `+${deg}°` : `${deg}°`}
                          </button>
                        ))}
                        {liveEdits > 0 && (
                          <button type="button" onClick={resetLiveEdits}>
                            {uiText("Restablecer")}
                          </button>
                        )}
                      </div>
                    </fieldset>
                    <fieldset>
                      <legend>{uiText("Acabados rápidos")}</legend>
                      <div className="swatches">
                        {LIVE_FINISHES.map((finish) => (
                          <button
                            key={finish.id}
                            type="button"
                            onClick={() =>
                              handleLiveEdit({
                                kind: "finish",
                                nodeId: editableId,
                                finishId: finish.id,
                              })
                            }
                          >
                            <span style={{ background: finish.swatch }} />
                            {finish.label}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    {liveError && <small role="status">{liveError}</small>}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <aside className="configurator-panel">
        <h1>{title}</h1>
        {offer && (
          <section className="scenario-list">
            <strong>{offer.studio}</strong>
            <small>
              {uiText("Revisión")} {offer.revision.slice(0, 12)}
            </small>
            <label>
              {uiText("Propuesta para elegir")}
              <select
                value={quotedId}
                onChange={(e) => selectQuote(e.target.value)}
              >
                <option value="">{uiText("Seleccionar propuesta")}</option>
                {offer.quotes.map((q) => (
                  <option key={q.scenarioId} value={q.scenarioId}>
                    {q.label}
                  </option>
                ))}
              </select>
            </label>
            {quote && (
              <>
                <strong>
                  {new Intl.NumberFormat(undefined, {
                    style: "currency",
                    currency: quote.currency,
                  }).format(quote.total)}
                </strong>
                {quote.unpriced > 0 && (
                  <p>{uiText("Partidas sin precio: {0}", [quote.unpriced])}</p>
                )}
                <button
                  disabled={readyQuote !== quotedId}
                  onClick={downloadChoice}
                >
                  {uiText("Descargar mi elección")}
                </button>
                <small>
                  {uiText(
                    "Devuelve el archivo al estudio para comunicar tu elección.",
                  )}
                </small>
              </>
            )}
          </section>
        )}
        {!!views.length && (
          <nav
            className="tour-chapters"
            aria-label={uiText("Recorrido por capítulos")}
          >
            {[...new Set(views.map((v) => v.chapter || "Recorrido"))].map(
              (chapter) => (
                <section key={chapter}>
                  <h2>{chapter}</h2>
                  {views
                    .filter((v) => (v.chapter || "Recorrido") === chapter)
                    .map((v) => (
                      <div key={v.id}>
                        <button
                          aria-pressed={activeView === v.id}
                          onClick={() => goToView(v)}
                        >
                          {v.name}
                        </button>
                        {activeView === v.id && v.description && (
                          <p>{v.description}</p>
                        )}
                      </div>
                    ))}
                </section>
              ),
            )}
          </nav>
        )}
        {!!ar?.length && <ARPanel models={ar} />}
        {scene.snapshots.length > 0 && !quote && (
          <button
            aria-pressed={comparing}
            onClick={() => setComparing((v) => !v)}
          >
            {comparing
              ? uiText("Volver a la escena")
              : uiText("Comparar escenarios")}
          </button>
        )}
        {products.length > 0 && (
          <label>
            {uiText("Ver mueble")}
            <select
              aria-label={uiText("Ver mueble")}
              value={products.some((n) => n.id === selected) ? selected! : ""}
              onChange={(e) => {
                setSelected(e.target.value || null);
                setView(e.target.value ? "product" : "scene");
              }}
            >
              <option value="">{uiText("Escena completa")}</option>
              {products.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {options.map((o) => (
          <fieldset
            key={o.id}
            className={selected === o.nodeId ? "highlight" : ""}
          >
            <legend>{o.label}</legend>
            <div className="swatches">
              {o.values.map((v) => (
                <button
                  key={v.id}
                  aria-pressed={(doc.selections[o.id] ?? o.initial) === v.id}
                  onClick={() =>
                    setDoc((d) => ({
                      ...d,
                      selections: { ...d.selections, [o.id]: v.id },
                    }))
                  }
                >
                  {v.color && <span style={{ background: v.color }} />}
                  {v.label}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        {!options.length && !quote && (
          <p>{uiText("Esta presentación no tiene opciones publicadas.")}</p>
        )}
        <button
          className="secondary"
          onClick={() => {
            selectQuote("");
          }}
        >
          {uiText("Restablecer propuesta")}
        </button>
        {Object.values(doc.resources).some((r) => r.credits?.length) && (
          <details className="asset-credits">
            <summary>{uiText("Modelos y licencias")}</summary>
            {[
              ...new Map(
                Object.values(doc.resources)
                  .flatMap((r) => r.credits ?? [])
                  .map((c) => [c.url + ":" + c.name, c]),
              ).values(),
            ].map((c) => (
              <p key={c.url + c.name}>
                <a href={c.url} target="_blank" rel="noreferrer">
                  {c.name}
                </a>{" "}
                · {c.author} · {c.license}
                <small>{c.notes}</small>
              </p>
            ))}
          </details>
        )}
      </aside>
    </div>
  );
}
