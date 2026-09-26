import { t as uiText } from "../../../packages/i18n";
import type { SceneNode, Project } from "../../../packages/document";
import { NumberField } from "./Fields";
export function ModelMetadataPanel({
  node,
  commit,
}: {
  node: SceneNode;
  commit: (edit: (d: Project) => void) => void;
}) {
  const data = node.commercial ?? {};
  const update = (patch: Partial<NonNullable<SceneNode["commercial"]>>) =>
    commit((d) => {
      const n = d.nodes.find((n) => n.id === node.id);
      if (n) n.commercial = { ...n.commercial, ...patch };
    });
  return (
    <details className="model-metadata">
      <summary>{uiText("Ficha y presupuesto")}</summary>
      {node.sourceInfo && (
        <p className="field-help">
          {uiText("IFC ·")} {node.sourceInfo.type} {uiText("· #")}
          {node.sourceInfo.expressId}
        </p>
      )}
      {(["sku", "manufacturer", "url"] as const).map((key) => (
        <label key={key}>
          {
            {
              sku: "SKU / Referencia",
              manufacturer: "Fabricante",
              url: "Enlace del producto",
            }[key]
          }
          <input
            key={node.id + key + (data[key] ?? "")}
            defaultValue={data[key] ?? ""}
            maxLength={key === "url" ? 1500 : 120}
            onBlur={(e) => {
              if (
                key === "url" &&
                e.target.value &&
                !/^https?:\/\//i.test(e.target.value)
              ) {
                e.target.setCustomValidity("Usa un enlace http o https");
                e.target.reportValidity();
                return;
              }
              e.target.setCustomValidity("");
              if (e.target.value !== (data[key] ?? String()))
                update({ [key]: e.target.value });
            }}
          />
        </label>
      ))}
      <label className="check">
        <input
          type="checkbox"
          checked={data.unitPrice !== undefined}
          onChange={(e) =>
            update({ unitPrice: e.target.checked ? 0 : undefined })
          }
        />
        {uiText("Asignar precio")}
      </label>
      <NumberField
        disabled={data.unitPrice === undefined}
        label={uiText("Precio por unidad")}
        value={data.unitPrice ?? 0}
        unit="moneda del presupuesto"
        onChange={(v) => update({ unitPrice: Math.max(0, v) })}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={data.include !== false}
          onChange={(e) => update({ include: e.target.checked })}
        />
        {uiText("Incluir en presupuesto")}
      </label>
      <p className="field-help">
        {uiText(
          "El precio se introduce manualmente. Se guarda en el proyecto y en los metadatos GLB de la pieza.",
        )}
      </p>
    </details>
  );
}
