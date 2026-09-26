import { t as uiText } from "../../../packages/i18n";
import { useRef, useState } from "react";
import type { JSONDocument } from "@gltf-transform/core";
import type { Project, SceneNode } from "../../../packages/document";
import {
  bindSource,
  makeSourceUnique,
  sourceRoot,
  sourceInstances,
} from "../../../packages/document/sources";
import { AssetCache } from "../../../packages/scene-core";
import { packGLTF } from "../../../packages/scene-core/gltf";
import {
  applyReimport,
  prepareReimport,
  type ReimportChoice,
  type ReimportPlan,
} from "../../../packages/scene-core/reimport";
import { invoke, native, storeAsset, unbase64 } from "./backend";
import { DialogBox } from "./EditorChrome";

export function SourcePanel({
  doc,
  node,
  cache,
  commit,
}: {
  doc: Project;
  node: SceneNode;
  cache: AssetCache;
  commit: (f: (d: Project) => void) => void;
}) {
  const root = sourceRoot(doc, node.id),
    instances = root ? sourceInstances(doc, root) : [];
  const [plan, setPlan] = useState<ReimportPlan | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [all, setAll] = useState(true),
    [paths, setPaths] = useState(false),
    [remove, setRemove] = useState(false),
    [bytes, setBytes] = useState(0),
    [choices, setChoices] = useState<Record<string, ReimportChoice>>({});
  const sessionKey = "atelier-blender-" + doc.id + "-" + (root?.id ?? node.id);
  const [external, setExternal] = useState(
    () => localStorage.getItem(sessionKey) ?? "",
  );
  const input = useRef<HTMLInputElement>(null);
  const stage = async (name: string, buffer: ArrayBuffer) => {
    if (!root) return;
    setBusy(true);
    setError("");
    try {
      if (buffer.byteLength > 200 * 1024 * 1024)
        throw Error(uiText("Límite: 200 MB por archivo"));
      if (/\.ifc$/i.test(name)) {
        const { convertIFC } = await import("../../../packages/scene-core/ifc");
        buffer = await convertIFC(buffer, name);
      }
      const hash = await storeAsset(buffer);
      if (hash === root.sourceBinding!.revision)
        throw Error(uiText("Este archivo ya es la revisión vinculada."));
      setPlan(await prepareReimport(doc, root.id, hash, name, cache, all));
      setBytes(buffer.byteLength);
      setChoices({});
      setPaths(false);
      setRemove(false);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const choose = async () => {
    if (!native) {
      input.current?.click();
      return;
    }
    setError("");
    try {
      const file = await invoke<{
        name: string;
        data?: string;
        json?: JSONDocument["json"];
        resources?: Record<string, string>;
      } | null>("choose_import");
      if (!file) return;
      await stage(
        file.name,
        file.data
          ? unbase64(file.data)
          : await packGLTF(
              file.json!,
              Object.fromEntries(
                Object.entries(file.resources ?? {}).map(([k, v]) => [
                  k,
                  new Uint8Array(unbase64(v)),
                ]),
              ),
            ),
      );
    } catch (e) {
      setError(String(e));
    }
  };
  const apply = () => {
    try {
      if (plan)
        commit((d) =>
          Object.assign(
            d,
            applyReimport(d, plan, choices, {
              acceptPaths: paths,
              removeMissing: remove,
              bytes,
            }),
          ),
        );
      setPlan(null);
      setError("");
    } catch (e) {
      setError(String(e));
    }
  };
  if (node.surfaceRole || node.roomConfig || node.referenceImage) return null;
  return (
    <details className="model-metadata">
      <summary>{uiText("Archivo de origen")}</summary>
      {root ? (
        <>
          <strong>{root.sourceBinding!.name}</strong>
          <p className="field-help">
            {instances.length}{" "}
            {instances.length === 1
              ? uiText("instancia vinculada")
              : uiText("instancias vinculadas")}{" "}
            {uiText("· Unidades de origen:")} {root.sourceBinding!.units}
          </p>
          {instances.length > 1 && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => setAll(e.target.checked)}
                />
                {uiText("Actualizar todas las instancias vinculadas")}
              </label>
              <button
                onClick={() => commit((d) => makeSourceUnique(d, root.id))}
              >
                {uiText("Hacer única esta instancia")}
              </button>
            </>
          )}
          <button disabled={busy} onClick={() => void choose()}>
            {busy
              ? uiText("Comparando archivo…")
              : uiText("Actualizar desde archivo…")}
          </button>
          <input
            ref={input}
            hidden
            type="file"
            accept=".glb,.ifc"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                void file.arrayBuffer().then((b) => stage(file.name, b));
              e.target.value = "";
            }}
          />
        </>
      ) : (
        <>
          <p className="field-help">
            {uiText(
              "Esta pieza conserva su recurso original. Vincúlala para revisar futuras actualizaciones del archivo.",
            )}
          </p>
          <button
            onClick={() => {
              try {
                commit((d) => {
                  let n = d.nodes.find((n) => n.id === node.id)!;
                  while (n.parentId) {
                    const p = d.nodes.find((p) => p.id === n.parentId);
                    if (!p || p.roomConfig || p.asset !== n.asset) break;
                    n = p;
                  }
                  const originalParent = n.parentId;
                  n.parentId = null;
                  bindSource([n], d.resources[n.asset]?.name ?? n.name);
                  n.parentId = originalParent;
                });
                setError("");
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            {uiText("Vincular al recurso original")}
          </button>
        </>
      )}
      {native && root && (
        <div className="external-editor-actions">
          <button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError("");
              void invoke<{ id: string }>("blender_start", {
                hash: root.sourceBinding!.revision,
              })
                .then((result) => {
                  setExternal(result.id);
                  localStorage.setItem(sessionKey, result.id);
                })
                .catch((e) => setError(String(e)))
                .finally(() => setBusy(false));
            }}
          >
            {uiText("Abrir origen en Blender")}
          </button>
          {external && (
            <button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setError("");
                void invoke<ArrayBuffer | number[]>("blender_result", {
                  id: external,
                })
                  .then((bytes) =>
                    stage(
                      root.sourceBinding!.name,
                      bytes instanceof ArrayBuffer
                        ? bytes
                        : new Uint8Array(bytes).buffer,
                    ),
                  )
                  .catch((e) => setError(String(e)))
                  .finally(() => setBusy(false));
              }}
            >
              {uiText("Recuperar cambios de Blender")}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              void invoke("blender_choose").catch((e) => setError(String(e)));
            }}
          >
            {uiText("Elegir Blender…")}
          </button>
          <small>
            {uiText(
              "Abre una copia del archivo de origen. En Blender: panel Atelier → Guardar para Atelier. Después revisa aquí las diferencias antes de aplicarlas.",
            )}
          </small>
        </div>
      )}
      {error && !plan && <p role="alert">{error}</p>}
      <DialogBox
        open={!!plan}
        title={uiText("Revisar actualización")}
        description={uiText("Compara la nueva fuente con tus cambios locales")}
        onClose={() => setPlan(null)}
        footer={
          <>
            <button
              className="primary"
              disabled={
                !plan ||
                (plan.ambiguous && !paths) ||
                plan.conflicts.some((c) => !choices[c.id])
              }
              onClick={apply}
            >
              {uiText("Aplicar actualización")}
            </button>
          </>
        }
      >
        {plan && (
          <>
            <p>
              <strong>{plan.name}</strong> · {plan.instanceIds.length}{" "}
              {uiText("instancias")}
            </p>
            <p>
              {Object.keys(plan.matches).length}{" "}
              {uiText("nodos conservan su identidad ·")} {plan.added.length}{" "}
              {uiText("añadidos ·")} {plan.removed.length} {uiText("ausentes")}
            </p>
            <p className="field-help">
              {uiText(
                "La colocación de cada instancia, sus acabados y variantes locales se conservan. Los cambios sin conflicto se actualizan desde el archivo.",
              )}
            </p>
            {plan.ambiguous && (
              <label className="check warning">
                <input
                  type="checkbox"
                  checked={paths}
                  onChange={(e) => setPaths(e.target.checked)}
                />
                {uiText(
                  "La jerarquía cambió y faltan identificadores estables. Aceptar la correspondencia por posición en el árbol.",
                )}
              </label>
            )}
            <details>
              <summary>{uiText("Correspondencias del archivo")}</summary>
              {plan.oldNodes
                .filter(
                  (n) =>
                    plan.matches[
                      n.sourceKey ? `id:${n.sourceKey}` : `path:${n.path}`
                    ],
                )
                .map((n) => {
                  const target =
                      plan.matches[
                        n.sourceKey ? `id:${n.sourceKey}` : `path:${n.path}`
                      ],
                    next = plan.newNodes.find(
                      (p) =>
                        (p.sourceKey
                          ? `id:${p.sourceKey}`
                          : `path:${p.path}`) === target,
                    )!;
                  return (
                    <p key={n.id}>
                      {n.name} [{n.path || uiText("raíz")}
                      {uiText("] →")} {next.name} [{next.path || uiText("raíz")}
                      {uiText("] ·")}{" "}
                      {n.sourceKey
                        ? uiText("Identificador")
                        : uiText("Jerarquía")}
                    </p>
                  );
                })}
            </details>
            {(plan.added.length > 0 || plan.removed.length > 0) && (
              <details>
                <summary>{uiText("Contenido añadido o ausente")}</summary>
                {plan.added.length > 0 && (
                  <p>
                    {uiText("Añadidos:")} {plan.added.join(", ")}
                  </p>
                )}
                {plan.removed.length > 0 && (
                  <p>
                    {uiText("Ausentes:")} {plan.removed.join(", ")}
                  </p>
                )}
              </details>
            )}
            {plan.removed.length > 0 && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={remove}
                  onChange={(e) => setRemove(e.target.checked)}
                />
                {uiText(
                  "Eliminar los nodos ausentes, su contenido descendiente y sus opciones dependientes. Desmarcado los conserva.",
                )}
              </label>
            )}
            {plan.conflicts.map((c) => (
              <label key={c.id}>
                {c.node} ·{" "}
                {
                  {
                    matrix: "Transformación",
                    name: uiText("Nombre"),
                    visible: "Visibilidad",
                  }[c.field]
                }
                <select
                  value={choices[c.id] ?? ""}
                  onChange={(e) =>
                    setChoices((v) => ({
                      ...v,
                      [c.id]: e.target.value as ReimportChoice,
                    }))
                  }
                >
                  <option value="" disabled>
                    {uiText("Elegir qué conservar")}
                  </option>
                  <option value="local">{uiText("Mi edición")}</option>
                  <option value="source">{uiText("Cambio del archivo")}</option>
                </select>
              </label>
            ))}
            {plan.conflicts.length > 1 && (
              <div className="row">
                <button
                  onClick={() =>
                    setChoices(
                      Object.fromEntries(
                        plan.conflicts.map((c) => [c.id, "local"]),
                      ),
                    )
                  }
                >
                  {uiText("Conservar mis cambios")}
                </button>
                <button
                  onClick={() =>
                    setChoices(
                      Object.fromEntries(
                        plan.conflicts.map((c) => [c.id, "source"]),
                      ),
                    )
                  }
                >
                  {uiText("Usar cambios de origen")}
                </button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </DialogBox>
    </details>
  );
}
