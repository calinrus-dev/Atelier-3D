import { useState } from "react";
import type { Project } from "../../../packages/document";
import {
  applyMeasurementEdit,
  dimensionCoordinates,
  resolveMeasurements,
  type MeasurementEndpoint,
} from "../../../packages/document/dimensions";
import { projectLevels } from "../../../packages/document/levels";
import type {
  Measurement,
  MeasurementPoint,
} from "../../../packages/document/precision";
import { t } from "../../../packages/i18n";
import { NumberField } from "./Fields";

type Props = {
  doc: Project;
  commit: (edit: (d: Project) => void) => void;
  unit: "m" | "cm" | "mm";
};
function EndpointFields({
  name,
  doc,
  value,
  fallback,
  change,
}: {
  name: string;
  doc: Project;
  value: MeasurementEndpoint;
  fallback?: MeasurementPoint;
  change: (p: MeasurementEndpoint) => void;
}) {
  return (
    <fieldset>
      <legend>{name}</legend>
      <label>
        {t("Referencia")}
        <select
          aria-label={t("{0} · {1}", [name, t("Referencia")])}
          value={value.nodeId ?? ""}
          onChange={(e) =>
            change({
              point: e.target.value
                ? [0, 0, 0]
                : value.nodeId && !doc.nodes.some((n) => n.id === value.nodeId)
                  ? (fallback ?? value.point)
                  : dimensionCoordinates(doc.nodes).position(value),
              nodeId: e.target.value || undefined,
            })
          }
        >
          <option value="">{t("Punto fijo")}</option>
          {value.nodeId && !doc.nodes.some((n) => n.id === value.nodeId) && (
            <option value={value.nodeId}>{t("Referencia perdida")}</option>
          )}
          {doc.nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
      </label>
      <div className="double">
        {(["X", "Y", "Z"] as const).map((axis, i) => (
          <NumberField
            key={axis}
            label={t("{0} · {1}", [name, axis])}
            unit="m"
            value={value.point[i]}
            onChange={(n) => {
              const point: MeasurementPoint = [...value.point];
              point[i] = n;
              change({ ...value, point });
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
function DimensionForm({
  doc,
  commit,
  unit,
  measurement,
  onClose,
}: { measurement?: Measurement; onClose: () => void } & Props) {
  const [name, setName] = useState(
    measurement?.name ?? t("Medida {0}", [(doc.measurements?.length ?? 0) + 1]),
  );
  const [a, setA] = useState<MeasurementEndpoint>(
    measurement?.anchorA ?? { point: measurement?.a ?? [0, 0, 0] },
  );
  const [b, setB] = useState<MeasurementEndpoint>(
    measurement?.anchorB ?? { point: measurement?.b ?? [1, 0, 0] },
  );
  const [mode, setMode] = useState<"plan" | "spatial">(
    measurement ? (measurement.projection ?? "spatial") : "plan",
  );
  const [units, setUnits] = useState(measurement?.unit ?? unit);
  const [offset, setOffset] = useState(measurement?.offset ?? 0.2);
  const [level, setLevel] = useState(measurement?.levelId ?? "");
  const [error, setError] = useState("");
  return (
    <form
      className="precision-panel"
      onSubmit={(e) => {
        e.preventDefault();
        if (e.currentTarget.querySelector('[aria-invalid="true"]')) {
          setError(t("Valor fuera de rango"));
          return;
        }
        try {
          const values = {
            name,
            a,
            b,
            projection: mode,
            unit: units,
            offset: mode === "plan" ? offset : 0,
            levelId: level || null,
          };
          commit((d) =>
            applyMeasurementEdit(
              d,
              measurement
                ? { action: "update", id: measurement.id, ...values }
                : { action: "insert", ...values },
            ),
          );
          onClose();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      }}
    >
      <label>
        {t("Nombre de la cota")}
        <input
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        {t("Tipo de cota")}
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
        >
          <option value="plan">{t("Cota en planta")}</option>
          <option value="spatial">{t("Distancia 3D")}</option>
        </select>
      </label>
      <label>
        {t("Unidad")}
        <select
          value={units}
          onChange={(e) => setUnits(e.target.value as typeof units)}
        >
          {(["m", "cm", "mm"] as const).map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </label>
      {mode === "plan" && (
        <>
          <NumberField
            label={t("Desfase de la línea")}
            unit="m"
            value={offset}
            min={-100}
            max={100}
            onChange={setOffset}
          />
          <label>
            {t("Planta de la cota")}
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="">{t("Seguir los extremos")}</option>
              {projectLevels(doc).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <p className="field-help">
        {t(
          "Los puntos fijos usan coordenadas del proyecto. Los puntos asociados usan los ejes locales del objeto, en metros.",
        )}
      </p>
      <EndpointFields
        doc={doc}
        name={t("Extremo A")}
        value={a}
        fallback={measurement?.a}
        change={setA}
      />
      <EndpointFields
        doc={doc}
        name={t("Extremo B")}
        value={b}
        fallback={measurement?.b}
        change={setB}
      />
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button type="submit">{t("Guardar cota")}</button>
        <button type="button" onClick={onClose}>
          {t("Cancelar")}
        </button>
      </div>
    </form>
  );
}
export function MeasurementEditor(props: Props) {
  const { doc, commit } = props;
  const [editing, setEditing] = useState<string | null>(null);
  const dims = resolveMeasurements(doc);
  return (
    <section>
      <button disabled={dims.length >= 100} onClick={() => setEditing("new")}>
        {t("Cota por coordenadas")}
      </button>
      {dims.map((m) => (
        <div className="measurement-row" key={m.id}>
          <label className="check">
            <input
              type="checkbox"
              checked={m.visible}
              aria-label={t("Mostrar {0}", [m.name])}
              onChange={(e) => {
                const visible = e.target.checked;
                commit((d) =>
                  applyMeasurementEdit(d, {
                    action: "update",
                    id: m.id,
                    visible,
                  }),
                );
              }}
            />
            {m.name} ·{" "}
            {m.status === "missing"
              ? t("Referencia perdida")
              : m.status === "mixed-levels"
                ? t("Referencias en plantas distintas")
                : m.label}
          </label>
          <button
            aria-label={t("Editar {0}", [m.name])}
            onClick={() => setEditing(m.id)}
          >
            {t("Editar")}
          </button>
          <button
            aria-label={t("Eliminar {0}", [m.name])}
            onClick={() => {
              commit((d) =>
                applyMeasurementEdit(d, { action: "remove", id: m.id }),
              );
              if (editing === m.id) setEditing(null);
            }}
          >
            ×
          </button>
        </div>
      ))}
      {editing && (
        <DimensionForm
          key={editing}
          {...props}
          measurement={doc.measurements?.find((m) => m.id === editing)}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
