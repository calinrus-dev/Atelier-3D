import { useState } from "react";
import { t } from "../../../packages/i18n";
import {
  applySolarStudy,
  solarPosition,
  solarStudySchema,
  type SolarStudy,
} from "../../../packages/document/solar-study";
import type { Project } from "../../../packages/document";

type Props = {
  study?: SolarStudy;
  commit: (edit: (doc: Project) => void) => void;
};
export function SolarStudyPanel(props: Props) {
  return (
    <details>
      <summary>{t("Estudio solar")}</summary>
      <SolarStudyFields key={JSON.stringify(props.study ?? null)} {...props} />
    </details>
  );
}
function SolarStudyFields({ study, commit }: Props) {
  const [form, setForm] = useState({
    latitude: study?.latitude.toString() ?? "",
    longitude: study?.longitude.toString() ?? "",
    date: study?.date ?? new Date().toISOString().slice(0, 10),
    time: study?.time ?? "12:00",
    offset: String((study?.utcOffsetMinutes ?? 0) / 60),
    north: String(study?.northDegrees ?? 0),
    ground: study?.ground ?? true,
  });
  const [error, setError] = useState("");
  function apply() {
    const parsed = solarStudySchema.safeParse({
      latitude: form.latitude.trim() ? +form.latitude : NaN,
      longitude: form.longitude.trim() ? +form.longitude : NaN,
      date: form.date,
      time: form.time,
      utcOffsetMinutes: form.offset.trim() ? +form.offset * 60 : NaN,
      northDegrees: form.north.trim() ? +form.north : NaN,
      ground: form.ground,
    });
    if (!parsed.success) {
      setError(
        t(
          "Revisa las coordenadas, la fecha, la hora, el desfase UTC y el norte.",
        ),
      );
      return;
    }
    commit((d) => {
      d.lighting = applySolarStudy(d.lighting, parsed.data);
    });
    setError("");
  }
  const position = study && solarPosition(study);
  return (
    <>
      <div className="double">
        <label>
          {t("Latitud (°)")}
          <input
            type="number"
            step="any"
            min="-90"
            max="90"
            value={form.latitude}
            onChange={(e) => setForm({ ...form, latitude: e.target.value })}
          />
        </label>
        <label>
          {t("Longitud este (°)")}
          <input
            type="number"
            step="any"
            min="-180"
            max="180"
            value={form.longitude}
            onChange={(e) => setForm({ ...form, longitude: e.target.value })}
          />
        </label>
        <label>
          {t("Fecha local")}
          <input
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
        </label>
        <label>
          {t("Hora local")}
          <input
            type="time"
            value={form.time}
            onChange={(e) => setForm({ ...form, time: e.target.value })}
          />
        </label>
        <label>
          {t("Desfase UTC (h)")}
          <input
            type="number"
            step="0.25"
            min="-12"
            max="14"
            value={form.offset}
            onChange={(e) => setForm({ ...form, offset: e.target.value })}
          />
        </label>
        <label>
          {t("Norte desde −Z (° horario)")}
          <input
            type="number"
            step="any"
            min="-180"
            max="180"
            value={form.north}
            onChange={(e) => setForm({ ...form, north: e.target.value })}
          />
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={form.ground}
          onChange={(e) => setForm({ ...form, ground: e.target.checked })}
        />
        {t("Suelo exterior para sombras")}
      </label>
      <p className="field-help">
        {t(
          "Introduce el desfase local de esa fecha, incluido el horario de verano. Las coordenadas se guardan en el proyecto.",
        )}
      </p>
      <button type="button" onClick={apply}>
        {t("Aplicar posición solar")}
      </button>
      {position && (
        <p role="status">
          {t("Acimut {0}° · altura {1}°", [
            position.azimuth.toFixed(1),
            position.elevation.toFixed(1),
          ])}
          {!position.daylight && " · " + t("Sol bajo el horizonte")}
        </p>
      )}
      {study && (
        <button
          type="button"
          onClick={() =>
            commit((d) => {
              if (d.lighting) {
                delete d.lighting.solarStudy;
                if (d.lighting.environment)
                  delete d.lighting.environment.studyGround;
              }
            })
          }
        >
          {t("Volver al sol manual")}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
