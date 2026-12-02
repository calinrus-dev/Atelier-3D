import { useMemo, useState } from "react";
import { currentLocale, t } from "../../../packages/i18n";
import type { Project } from "../../../packages/document";
import { prepareProposalComparison } from "../../../packages/export-core/proposal-analysis";

const pageSize = 10;
function PageControls({
  offset,
  total,
  change,
}: {
  offset: number;
  total: number;
  change: (offset: number) => void;
}) {
  if (total <= pageSize) return null;
  return (
    <div className="row">
      <button
        disabled={offset === 0}
        onClick={() => change(Math.max(0, offset - pageSize))}
      >
        {t("Anterior")}
      </button>
      <small>
        {offset + 1}–{Math.min(total, offset + pageSize)} / {total}
      </small>
      <button
        disabled={offset + pageSize >= total}
        onClick={() => change(offset + pageSize)}
      >
        {t("Siguiente")}
      </button>
    </div>
  );
}

export function BudgetComparison({
  document: doc,
  leftId,
  rightId,
}: {
  document: Project;
  leftId: string | null;
  rightId: string | null;
}) {
  const compare = useMemo(
    () => prepareProposalComparison(doc, leftId, rightId),
    [doc, leftId, rightId],
  );
  const [offset, setOffset] = useState(0),
    [roomOffset, setRoomOffset] = useState(0);
  const [selection, setSelection] = useState<{ id: string; name: string }>();
  const [linesOpen, setLinesOpen] = useState(false);
  const result = compare({
    offset,
    roomOffset,
    limit: pageSize,
    roomId: selection?.id,
  });
  const { left, right, delta } = result,
    locale = currentLocale();
  function money(
    value: number | null | undefined,
    currency: string,
    precision = 2,
  ) {
    return value == null
      ? "—"
      : value.toLocaleString(locale, {
          style: "currency",
          currency,
          maximumFractionDigits: precision,
        });
  }
  function entry(
    value: (typeof result.lines.items)[number]["left"],
    currency: string,
  ) {
    if (!value) return "—";
    return (
      <>
        {value.total === null ? t("Sin precio") : money(value.total, currency)}
        <small>
          {value.quantity.toLocaleString(locale, { maximumFractionDigits: 4 })}{" "}
          {value.unit} ×{" "}
          {value.unitPrice === null
            ? t("Sin precio")
            : money(value.unitPrice, currency, 6)}
        </small>
      </>
    );
  }
  function selectRoom(room?: { id: string; name: string }) {
    setSelection(room);
    setOffset(0);
    setLinesOpen(true);
  }
  return (
    <details className="budget-comparison" open>
      <summary>{t("Presupuesto por estancia")}</summary>
      {(left.unpriced > 0 || right.unpriced > 0) && (
        <p>
          {t("Partidas sin precio: {0} ({1}) · {2} ({3})", [
            left.label,
            left.unpriced,
            right.label,
            right.unpriced,
          ])}{" "}
          · {t("Los totales solo incluyen las partidas con precio.")}
        </p>
      )}
      {!result.sameCurrency && (
        <p>{t("Las propuestas utilizan divisas distintas.")}</p>
      )}
      {[left, right]
        .filter(
          (s, i, array) =>
            s.budgetSource === "inherited" &&
            array.findIndex((v) => v.scenarioId === s.scenarioId) === i,
        )
        .map((s) => (
          <p key={s.scenarioId}>
            {t(
              "«{0}» utiliza las condiciones actuales del proyecto porque la captura no guardó el presupuesto.",
              [s.label],
            )}
          </p>
        ))}
      <div className="budget-table">
        <table>
          <thead>
            <tr>
              <th>{t("Estancia")}</th>
              <th>{left.label}</th>
              <th>{right.label}</th>
              <th>{t("Diferencia")}</th>
            </tr>
          </thead>
          <tbody>
            {result.rooms.items.map((room) => (
              <tr key={room.id}>
                <th scope="row">
                  <button
                    onClick={() =>
                      selectRoom(selection?.id === room.id ? undefined : room)
                    }
                    aria-pressed={selection?.id === room.id}
                  >
                    {room.name}
                  </button>
                </th>
                <td>{money(room.left?.subtotal, left.currency)}</td>
                <td>{money(room.right?.subtotal, right.currency)}</td>
                <td>{money(room.delta, right.currency)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t("Subtotal antes de impuestos")}</th>
              <td>{money(left.subtotal, left.currency)}</td>
              <td>{money(right.subtotal, right.currency)}</td>
              <td>{money(delta.subtotal, right.currency)}</td>
            </tr>
            <tr>
              <th scope="row">{t("Impuestos (%)")}</th>
              <td>
                {money(left.tax, left.currency)} ({left.taxRate}%)
              </td>
              <td>
                {money(right.tax, right.currency)} ({right.taxRate}%)
              </td>
              <td>{money(delta.tax, right.currency)}</td>
            </tr>
            <tr>
              <th scope="row">{t("Total con impuestos")}</th>
              <td>{money(left.total, left.currency)}</td>
              <td>{money(right.total, right.currency)}</td>
              <td>{money(delta.total, right.currency)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <PageControls
        offset={roomOffset}
        total={result.rooms.total}
        change={setRoomOffset}
      />
      <small>{t("Importes por estancia antes de impuestos.")}</small>
      <details
        open={linesOpen}
        onToggle={(e) => setLinesOpen(e.currentTarget.open)}
      >
        <summary>
          {t("Partidas que cambian")} ({result.lines.total})
          {selection ? " · " + selection.name : ""}
        </summary>
        {selection && (
          <button onClick={() => selectRoom()}>
            {t("Todas las estancias")}
          </button>
        )}
        {result.lines.total === 0 ? (
          <p>{t("No hay cambios en las partidas.")}</p>
        ) : (
          <div className="budget-table">
            <table>
              <thead>
                <tr>
                  <th>{t("Concepto")}</th>
                  <th>{left.label}</th>
                  <th>{right.label}</th>
                  <th>{t("Diferencia")}</th>
                </tr>
              </thead>
              <tbody>
                {result.lines.items.map((line, i) => (
                  <tr key={i}>
                    <td>
                      {line.left &&
                      line.right &&
                      line.left.name !== line.right.name
                        ? line.left.name + " → " + line.right.name
                        : (line.right ?? line.left)!.name}
                      <small>
                        {line.roomName} ·{" "}
                        {line.status === "added"
                          ? t("Partida añadida")
                          : line.status === "removed"
                            ? t("Partida retirada")
                            : t("Partida modificada")}
                      </small>
                    </td>
                    <td>{entry(line.left, left.currency)}</td>
                    <td>{entry(line.right, right.currency)}</td>
                    <td>
                      {money(line.delta, right.currency)}
                      {line.delta === null && !!line.pricedSubtotalDelta && (
                        <small>
                          {t("Variación del subtotal con precio: {0}", [
                            money(line.pricedSubtotalDelta, right.currency),
                          ])}
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PageControls
          offset={offset}
          total={result.lines.total}
          change={setOffset}
        />
      </details>
    </details>
  );
}
