import { t as uiText } from "../../../packages/i18n";
import type { FinishSupply } from "../../../packages/document/commercial";
import { NumberField } from "./Fields";

export function FinishSupplyPanel({
  supply,
  currency,
  change,
}: {
  supply?: FinishSupply;
  currency: string;
  change: (value: FinishSupply | undefined) => void;
}) {
  const patch = (value: Partial<FinishSupply>) => {
    if (supply) change({ ...supply, ...value });
  };
  return (
    <details className="architecture-panel">
      <summary>{uiText("Suministro de acabado")}</summary>
      <label className="check">
        <input
          type="checkbox"
          checked={!!supply && supply.include !== false}
          onChange={(e) => {
            if (supply) patch({ include: e.target.checked });
            else
              change({
                sku: "",
                manufacturer: "",
                quantity: 1,
                unit: "ud",
                unitPrice: null,
              });
          }}
        />
        {uiText("Incluir suministro en el presupuesto")}
      </label>
      {supply && (
        <>
          <label>
            {uiText("Referencia")}
            <input
              value={supply.sku}
              maxLength={120}
              onChange={(e) => patch({ sku: e.target.value })}
            />
          </label>
          <label>
            {uiText("Fabricante")}
            <input
              value={supply.manufacturer}
              maxLength={160}
              onChange={(e) => patch({ manufacturer: e.target.value })}
            />
          </label>
          <label>
            {uiText("Unidad")}
            <select
              value={supply.unit}
              onChange={(e) =>
                patch({ unit: e.target.value as FinishSupply["unit"] })
              }
            >
              <option value="ud">ud</option>
              <option value="m²">m²</option>
            </select>
          </label>
          <NumberField
            label={uiText("Cantidad manual por instancia")}
            unit={supply.unit}
            value={supply.quantity}
            min={0.001}
            max={100000}
            onChange={(quantity) => patch({ quantity })}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={supply.unitPrice !== null}
              onChange={(e) =>
                patch({ unitPrice: e.target.checked ? 0 : null })
              }
            />
            {uiText("Asignar precio")}
          </label>
          <NumberField
            label={uiText("Precio por unidad")}
            unit={currency + "/" + supply.unit}
            value={supply.unitPrice ?? 0}
            disabled={supply.unitPrice === null}
            min={0}
            max={1000000}
            onChange={(unitPrice) => patch({ unitPrice })}
          />
        </>
      )}
    </details>
  );
}
