import { t as uiText } from "../../../packages/i18n";
import { useState } from "react";
import { Vector3 } from "three";
import type { Project } from "../../../packages/document";
import {
  duplicateNodes,
  selectionRoots,
  transformLocked,
} from "../../../packages/document/selection";
import {
  alignObjects,
  distributeObjects,
  worldShift,
} from "../../../packages/scene-core/arrange";
import { AssetCache, buildScene } from "../../../packages/scene-core";
import { validatePlacement } from "../../../packages/scene-core/constraints";
import type { BuiltScene } from "../../../packages/viewer-runtime/Viewport";
import { NumberField } from "./Fields";
export function ArrangementPanel({
  doc,
  built,
  ids,
  primary,
  cache,
  limits,
  transforms,
  commit,
  onSelect,
}: {
  doc: Project;
  built: BuiltScene | null;
  ids: string[];
  primary: string;
  cache: AssetCache;
  limits: boolean;
  transforms: (matrices: Record<string, number[]>) => void;
  commit: (fn: (d: Project) => void) => void;
  onSelect: (ids: string[]) => void;
}) {
  const [axis, setAxis] = useState<"x" | "y" | "z">("x"),
    [edge, setEdge] = useState<"min" | "center" | "max">("center"),
    [count, setCount] = useState(2),
    [spacing, setSpacing] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const roots = selectionRoots(doc.nodes, ids),
    locked = roots.some(
      (n) => transformLocked(doc.nodes, n.id) || n.roomConfig || n.surfaceRole,
    );
  const action = (fn: () => void) => {
    try {
      fn();
      setError("");
    } catch (e) {
      setError(String(e));
    }
  };
  const objects = roots.flatMap((n) => {
    const o = built?.map.get(n.id);
    return o ? [o] : [];
  });
  const repeat = async () => {
    setBusy(true);
    setError("");
    let candidate: BuiltScene | undefined;
    try {
      const next = structuredClone(doc),
        added: string[] = [];
      for (let i = 1; i <= count; i++) {
        const delta = new Vector3();
        delta[axis] = spacing * i;
        const matrices = Object.fromEntries(
          objects.map((o) => [o.userData.atelierId, worldShift(o, delta)]),
        );
        added.push(...duplicateNodes(next, ids, matrices));
      }
      if (next.nodes.length > 10000)
        throw Error(uiText("La repetición supera 10.000 elementos."));
      if (limits) {
        candidate = await buildScene(next, cache);
        validatePlacement(
          next,
          candidate.map,
          Object.fromEntries(
            next.nodes
              .filter((n) => added.includes(n.id))
              .map((n) => [n.id, n.matrix]),
          ),
          true,
        );
      }
      commit((d) => {
        if (d.modified !== doc.modified)
          throw Error(uiText("El proyecto cambió. Repite la operación."));
        d.nodes = next.nodes;
        d.options = next.options;
        d.selections = next.selections;
        d.lights = next.lights;
      });
      onSelect(added);
    } catch (e) {
      setError(String(e));
    } finally {
      candidate?.dispose();
      setBusy(false);
    }
  };
  return (
    <details className="inspector-disclosure">
      <summary>{uiText("Alinear y repetir")}</summary>
      <fieldset disabled={!built || locked || busy}>
        <label>
          {uiText("Eje")}
          <select
            value={axis}
            onChange={(e) => setAxis(e.target.value as typeof axis)}
          >
            <option value="x">{uiText("X · Ancho")}</option>
            <option value="y">{uiText("Y · Altura")}</option>
            <option value="z">{uiText("Z · Fondo")}</option>
          </select>
        </label>
        {roots.length > 1 && (
          <>
            <label>
              {uiText("Alineación")}
              <select
                value={edge}
                onChange={(e) => setEdge(e.target.value as typeof edge)}
              >
                <option value="min">{uiText("Borde inferior")}</option>
                <option value="center">{uiText("Centro")}</option>
                <option value="max">{uiText("Borde superior")}</option>
              </select>
            </label>
            <small>
              {uiText("Referencia:")}{" "}
              {doc.nodes.find((n) => n.id === primary)?.name}
            </small>
            <button
              onClick={() =>
                action(() =>
                  transforms(alignObjects(objects, primary, axis, edge)),
                )
              }
            >
              {uiText("Alinear selección")}
            </button>
            <button
              disabled={roots.length < 3}
              onClick={() =>
                action(() => transforms(distributeObjects(objects, axis)))
              }
            >
              {uiText("Igualar espacios")}
            </button>
          </>
        )}
        <NumberField
          label={uiText("Copias adicionales")}
          unit=""
          value={count}
          onChange={(n) => {
            if (!Number.isInteger(n) || n < 1 || n > 20)
              throw Error(uiText("Usa de 1 a 20 copias"));
            setCount(n);
          }}
        />
        <NumberField
          label={uiText("Distancia entre copias")}
          unit="m"
          value={spacing}
          onChange={(n) => {
            if (Math.abs(n) < 0.01 || Math.abs(n) > 100)
              throw Error(uiText("Usa entre 1 cm y 100 m"));
            setSpacing(n);
          }}
        />
        <button onClick={() => void repeat()}>
          {busy
            ? uiText("Comprobando posiciones…")
            : uiText("Crear repetición")}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
