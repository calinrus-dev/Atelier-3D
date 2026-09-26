import type { Project, SceneNode } from "../../../packages/document";
import { nodeSchema } from "../../../packages/document";
import { NumberField } from "./Fields";
export function StairPanel({
  node,
  commit,
}: {
  node: SceneNode;
  commit: (f: (d: Project) => void) => void;
}) {
  const stairs = node.stairs!;
  const rise = stairs.height / stairs.steps,
    tread = stairs.depth / stairs.steps;
  return (
    <section>
      <h3>Escalera recta</h3>
      <div className="double">
        {(["width", "height", "depth", "steps"] as const).map((key, i) => (
          <NumberField
            key={key}
            label={["Ancho útil", "Desnivel", "Desarrollo", "Peldaños"][i]}
            unit={key === "steps" ? "" : "m"}
            value={stairs[key]}
            onChange={(value) =>
              commit((d) => {
                const n = d.nodes.find((n) => n.id === node.id)!;
                n.stairs = nodeSchema.shape.stairs.parse({
                  ...n.stairs,
                  [key]: value,
                });
              })
            }
          />
        ))}
      </div>
      <p className="field-help">
        Contrahuella {(rise * 100).toFixed(1)} cm · Huella{" "}
        {(tread * 100).toFixed(1)} cm
      </p>
      {(rise > 0.24 || tread < 0.2) && (
        <p role="status">
          Revisa las proporciones. El recorrido admite escalones de hasta 24 cm;
          una huella corta dificulta el paso.
        </p>
      )}
      <p className="field-help">
        La altura es el desnivel entre suelos. Ajusta los huecos de ambas
        plantas para dejar libre el paso.
      </p>
    </section>
  );
}
