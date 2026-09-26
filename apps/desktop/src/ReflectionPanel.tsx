import { t as uiText } from "../../../packages/i18n";
import type { Project, SceneNode } from "../../../packages/document";
export function ReflectionPanel({
  node,
  commit,
}: {
  node: SceneNode;
  commit: (edit: (d: Project) => void) => void;
}) {
  const value = node.mirror ?? {
    enabled: false,
    axis: "auto" as const,
    reverse: false,
  };
  const change = (patch: Partial<typeof value>) =>
    commit((d) => {
      const n = d.nodes.find((n) => n.id === node.id)!;
      n.mirror = { ...value, ...patch };
    });
  return (
    <details className="model-metadata">
      <summary>{uiText("Reflejo planar")}</summary>
      <label className="check">
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => change({ enabled: e.target.checked })}
        />
        {uiText("Usar como espejo plano")}
      </label>
      {value.enabled && (
        <>
          <label>
            {uiText("Normal de la superficie")}
            <select
              value={value.axis}
              onChange={(e) =>
                change({ axis: e.target.value as typeof value.axis })
              }
            >
              <option value="auto">
                {uiText("Automática · eje de menor espesor")}
              </option>
              <option value="x">X</option>
              <option value="y">Y</option>
              <option value="z">Z</option>
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={value.reverse}
              onChange={(e) => change({ reverse: e.target.checked })}
            />
            {uiText("Invertir cara")}
          </label>
          <p className="field-help">
            {uiText(
              "Un espejo activo por vista, sobre una superficie rectangular. Se incluye en PNG y vídeo; XR conserva el material sin esta pasada adicional.",
            )}
          </p>
        </>
      )}
    </details>
  );
}
