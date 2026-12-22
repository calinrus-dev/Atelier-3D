import { t as uiText } from "../i18n";
import { useCallback, useMemo, useRef, useState } from "react";
import { descendants, type Project } from "../document";
import { AssetCache } from "../scene-core";
import {
  applyLiveEdit,
  liveTarget,
  type LiveEditAction,
} from "../scene-core/live-edit";
import {
  commitSession,
  liveChanges,
  redoSession,
  resetSession,
  startSession,
  undoSession,
} from "../document/live-session";
import { LiveEditPanel, useHistoryKeys } from "./LiveEditPanel";
import type { LiveHistory } from "./xr-panel";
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
  const [session, setSession] = useState(() => startSession(scene));
  const doc = session.doc;
  const latest = useRef(session);
  latest.current = session;
  const [liveError, setLiveError] = useState("");
  const [part, setPart] = useState<string | undefined>();
  const [built, setBuilt] = useState<BuiltScene | null>(null);
  const [quotedId, setQuotedId] = useState("");
  const [readyQuote, setReadyQuote] = useState("");
  const quote = offer?.quotes.find((q) => q.scenarioId === quotedId);
  const selectQuote = (id: string) => {
    const snapshot = scene.snapshots.find((s) => s.id === id);
    const next = snapshot ? scenarioDocument(scene, snapshot) : scene;
    setSession(startSession(next));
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
  const target =
    !quote && selected && built && doc.nodes.some((n) => n.id === selected)
      ? liveTarget(doc, selected, built.map)
      : null;
  const chooseVariant = (id: string, value: string) =>
    setSession((s) =>
      s.doc.selections[id] === value
        ? s
        : commitSession(s, {
            ...s.doc,
            selections: { ...s.doc.selections, [id]: value },
          }),
    );
  const handleLiveEdit = (action: LiveEditAction): boolean => {
    if (!built) return false;
    try {
      // A headset can fire two edits between renders: always start from the last.
      const current = latest.current;
      latest.current = commitSession(
        current,
        applyLiveEdit(current.doc, action, built.map, current.base),
      );
      setSession(latest.current);
      setLiveError("");
      if (action.kind === "hide") setSelected(null);
      return true;
    } catch (error) {
      setLiveError(error instanceof Error ? error.message : String(error));
      return false;
    }
  };
  const travel = useCallback((move: typeof undoSession) => {
    latest.current = move(latest.current);
    setSession(latest.current);
    setLiveError("");
  }, []);
  const history: LiveHistory = useMemo(
    () => ({
      canUndo: session.past.length > 0,
      canRedo: session.future.length > 0,
      undo: () => travel(undoSession),
      redo: () => travel(redoSession),
      reset: () => travel(resetSession),
    }),
    [session, travel],
  );
  useHistoryKeys(history);
  const changed = useMemo(
    () => (session.past.length ? liveChanges(session.base, session.doc) : null),
    [session],
  );
  // People count sofas, not the meshes a sofa is made of.
  const changes = changed
    ? new Set(changed.nodes.map((n) => furnitureSelection(doc.nodes, n.id)))
        .size + Object.keys(changed.selections).length
    : 0;
  const downloadChanges = () => {
    if (!changed) return;
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(changed, null, 2)], {
          type: "application/json",
        }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = `atelier-cambios-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const select = (id: string | null) => {
    const piece = id
      ? ((built && liveTarget(doc, id, built.map)?.id) ??
        furnitureSelection(doc.nodes, id))
      : null;
    setSelected(piece);
    setLiveError("");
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
              activeViewId={activeView}
              onTourView={goToView}
              document={doc}
              onXRView={(v) => setActiveView(v.id)}
              onReady={(built) => {
                setBuilt(built);
                setReadyQuote(quotedId);
              }}
              onVariant={quote ? undefined : chooseVariant}
              onLiveEdit={quote ? undefined : handleLiveEdit}
              liveHistory={quote ? undefined : history}
              liveMessage={liveError}
              onOpenXRBrowser={onOpenXRBrowser}
              cache={cache}
              selected={selected}
              onSelect={select}
              onPickPart={setPart}
              viewMode={view}
              onViewMode={setView}
              roomId={containingRoom(doc.nodes, selected)?.id}
            />
            {(selectedOptions.length > 0 || target) && (
              <div className={`floating-variants ${target ? "live" : ""}`}>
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
                          onClick={() => chooseVariant(o.id, v.id)}
                        >
                          {v.color && <span style={{ background: v.color }} />}
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
                {target && built && (
                  <LiveEditPanel
                    doc={doc}
                    selected={target.id}
                    part={part}
                    map={built.map}
                    history={history}
                    error={liveError}
                    onPart={setPart}
                    onEdit={handleLiveEdit}
                  />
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
                  onClick={() => chooseVariant(o.id, v.id)}
                >
                  {v.color && <span style={{ background: v.color }} />}
                  {v.label}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        {!quote && changes > 0 && (
          <section className="visit-changes">
            <strong>{uiText("Tus cambios · {0}", [changes])}</strong>
            <div className="live-edit-row">
              <button onClick={downloadChanges}>
                {uiText("Guardar mis cambios")}
              </button>
              <button className="secondary" onClick={history.reset}>
                {uiText("Descartar")}
              </button>
            </div>
            <small>
              {uiText(
                "El estudio puede abrir este archivo en el proyecto original.",
              )}
            </small>
          </section>
        )}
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
