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
      <summary>Recorrido y colisión</summary>
      <label>
        Obstáculos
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
          <option value="inherit">Heredar del grupo</option>
          <option value="solid">Objeto sólido</option>
          <option value="surface">Edificio · superficies</option>
          <option value="none">Sin colisión</option>
        </select>
      </label>
      <label>
        Apoyo al caminar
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
          <option value="inherit">Heredar del grupo</option>
          <option value="true">Usar caras transitables</option>
          <option value="false">No es un suelo</option>
        </select>
      </label>
      <small>
        Los edificios importados se recorren por sus caras interiores. Los
        objetos sólidos también bloquean su volumen. El recorrido respeta
        escalones y huecos.
      </small>
    </details>
  );
}
