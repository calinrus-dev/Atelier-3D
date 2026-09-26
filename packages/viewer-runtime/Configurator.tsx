import { useState } from "react";
import { descendants, type Project } from "../document";
import { AssetCache } from "../scene-core";
import { Viewport, type ViewMode } from "./Viewport";
import { furnitureSelection, containingRoom } from "../document/organization";
import { ScenarioCompare } from "./ScenarioCompare";
import { ARPanel } from "./ARPanel";
import type { ARModel } from "../export-core/ar";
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
  const [view, setView] = useState<ViewMode>(
    scene.camera.projection === "orthographic" ? "plan" : "scene",
  );
  const products = doc.nodes.filter((n) => n.catalogId);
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
                  aria-label="Cerrar variantes de la pieza"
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
        {!!ar?.length && <ARPanel models={ar} />}
        {scene.snapshots.length > 0 && (
          <button
            aria-pressed={comparing}
            onClick={() => setComparing((v) => !v)}
          >
            {comparing ? "Volver a la escena" : "Comparar escenarios"}
          </button>
        )}
        {products.length > 0 && (
          <label>
            Ver mueble
            <select
              aria-label="Ver mueble"
              value={products.some((n) => n.id === selected) ? selected! : ""}
              onChange={(e) => {
                setSelected(e.target.value || null);
                setView(e.target.value ? "product" : "scene");
              }}
            >
              <option value="">Escena completa</option>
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
          <p>Esta presentación no tiene opciones publicadas.</p>
        )}
        <button className="secondary" onClick={() => setDoc(scene)}>
          Restablecer propuesta
        </button>
        <small>Presentación local · Atelier 3D</small>
        {Object.values(doc.resources).some((r) => r.credits?.length) && (
          <details className="asset-credits">
            <summary>Modelos y licencias</summary>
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
