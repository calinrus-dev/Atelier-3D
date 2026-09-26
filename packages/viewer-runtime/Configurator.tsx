import { t as uiText } from "../i18n";
import { useState } from "react";
import { descendants, type Project } from "../document";
import { AssetCache } from "../scene-core";
import { Viewport, type ViewMode } from "./Viewport";
import { furnitureSelection, containingRoom } from "../document/organization";
import { ScenarioCompare } from "./ScenarioCompare";
import { ARPanel } from "./ARPanel";
import type { ARModel } from "../export-core/ar";
import type { CameraJump, SavedView } from "./PlanNavigator";
export function Configurator({
  scene,
  cache,
  title,
  onOpenXRBrowser,
  ar,
}: {
  scene: Project;
  cache: AssetCache;
  title: string;
  onOpenXRBrowser?: () => void;
  ar?: ARModel[];
}) {
  const [doc, setDoc] = useState(scene);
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
  const options = doc.options.filter((o) => o.published);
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
              onTourView={goToView}
              document={doc}
              onVariant={(id, value) =>
                setDoc((d) => ({
                  ...d,
                  selections: { ...d.selections, [id]: value },
                }))
              }
              onOpenXRBrowser={onOpenXRBrowser}
              cache={cache}
              selected={selected}
              onSelect={(id) => setSelected(furnitureSelection(doc.nodes, id))}
              viewMode={view}
              onViewMode={setView}
              roomId={containingRoom(doc.nodes, selected)?.id}
            />
            {selectedOptions.length > 0 && (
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
              </div>
            )}
          </>
        )}
      </div>
      <aside className="configurator-panel">
        <h1>{title}</h1>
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
        {scene.snapshots.length > 0 && (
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
        {!options.length && (
          <p>{uiText("Esta presentación no tiene opciones publicadas.")}</p>
        )}
        <button
          className="secondary"
          onClick={() => {
            setDoc(scene);
            setSelected(null);
            setActiveView(null);
            setJump(undefined);
            setView(
              scene.camera.projection === "orthographic" ? "plan" : "scene",
            );
            setReset((v) => v + 1);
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
