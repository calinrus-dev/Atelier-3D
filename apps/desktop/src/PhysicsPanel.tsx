import { t as uiText } from "../../../packages/i18n";
import type { Project, SceneNode } from "../../../packages/document";
export function PhysicsPanel({
  node,
  commit,
}: {
  node: SceneNode;
  commit: (edit: (d: Project) => void) => void;
}) {
  if (node.roomConfig || node.referenceImage) return null;
  const change = (patch: Partial<SceneNode>) =>
    commit((d) =>
      Object.assign(
        d.nodes.find((n) => n.id === node.id)!,
        patch,
      ),
    );
  return (
    <details className="model-metadata">
      <summary>{uiText("Recorrido y colisión")}</summary>
      <label>
        {uiText("Obstáculos")}
        <select
          value={node.collisionMode ?? "inherit"}
          onChange={(e) =>
            change({
              collisionMode:
                e.target.value === "inherit"
                  ? undefined
                  : (e.target.value as SceneNode["collisionMode"]),
            })
          }
        >
          <option value="inherit">{uiText("Heredar del grupo")}</option>
          <option value="solid">{uiText("Objeto sólido")}</option>
          <option value="surface">{uiText("Edificio · superficies")}</option>
          <option value="none">{uiText("Sin colisión")}</option>
        </select>
      </label>
      <label>
        {uiText("Apoyo al caminar")}
        <select
          value={
            node.walkable === undefined ? "inherit" : String(node.walkable)
          }
          onChange={(e) =>
            change({
              walkable:
                e.target.value === "inherit"
                  ? undefined
                  : e.target.value === "true",
            })
          }
        >
          <option value="inherit">{uiText("Heredar del grupo")}</option>
          <option value="true">{uiText("Usar caras transitables")}</option>
          <option value="false">{uiText("No es un suelo")}</option>
        </select>
      </label>
      <small>
        {uiText(
          "Los edificios importados se recorren por sus caras interiores. Los objetos sólidos también bloquean su volumen. El recorrido respeta escalones y huecos.",
        )}
      </small>
    </details>
  );
}
