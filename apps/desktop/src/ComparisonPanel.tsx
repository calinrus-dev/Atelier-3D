import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import { Box3, Vector3 } from "three";
import type { Project, SceneNode } from "../../../packages/document";
import { AssetCache } from "../../../packages/scene-core";
import {
  Viewport,
  type BuiltScene,
} from "../../../packages/viewer-runtime/Viewport";
export function ComparisonPanel({
  document: doc,
  cache,
  targets,
  selection,
  built,
}: {
  document: Project;
  cache: AssetCache;
  targets: SceneNode[];
  selection: string[];
  built: BuiltScene | null;
}) {
  const [ids, setIds] = useState([
      selection[0] ?? targets[0]?.id ?? "",
      selection[1] ??
        targets.find((n) => n.id !== (selection[0] ?? targets[0]?.id))?.id ??
        targets[0]?.id ??
        "",
    ]),
    [reset, setReset] = useState([0, 0]);
  return (
    <div className="comparison-editor">
      <p className="field-help">
        {uiText(
          "Dos vistas independientes. Alt + arrastre gira la vista; la rueda permite acercarte. Las cotas corresponden al espacio ocupado por cada modelo en la escena.",
        )}
      </p>
      <div className="comparison-panes">
        {ids.map((id, i) => {
          const o = built?.map.get(id),
            size = o
              ? new Box3().setFromObject(o).getSize(new Vector3())
              : null;
          return (
            <section className="comparison-pane" key={i}>
              <div className="comparison-heading">
                <select
                  aria-label={uiText("Modelo {0} de comparación", [i + 1])}
                  value={id}
                  onChange={(e) =>
                    setIds((v) =>
                      v.map((n, j) => (i === j ? e.target.value : n)),
                    )
                  }
                >
                  {targets.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    setReset((v) => v.map((n, j) => (j === i ? n + 1 : n)))
                  }
                >
                  {uiText("Encuadrar")}
                </button>
              </div>
              <Viewport
                key={id + ":" + reset[i]}
                document={doc}
                cache={cache}
                selected={id}
                viewMode="product"
                cutaway
                guides={false}
              />
              <footer>
                {size
                  ? uiText("{0} cm", [
                      size
                        .toArray()
                        .map((v) => (v * 100).toFixed(1))
                        .join(" × "),
                    ])
                  : ""}
                <small>
                  {uiText("Ancho × alto × fondo · encuadre independiente")}
                </small>
              </footer>
            </section>
          );
        })}
      </div>
    </div>
  );
}
