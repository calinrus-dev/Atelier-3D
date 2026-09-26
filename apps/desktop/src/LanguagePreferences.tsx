import { useState } from "react";
import {
  currentLocale,
  locales,
  setLocale,
  t as uiText,
  type Locale,
} from "../../../packages/i18n";
export function LanguagePreferences({
  beforeApply,
  disabled,
}: {
  beforeApply: () => Promise<void>;
  disabled?: boolean;
}) {
  const [locale, select] = useState(currentLocale()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <section>
      <label>
        {uiText("Idioma")}
        <select
          value={locale}
          disabled={busy || disabled}
          onChange={(e) => select(e.target.value as Locale)}
        >
          {Object.entries(locales).map(([id, name]) => (
            <option key={id} value={id} lang={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button
        disabled={busy || disabled || locale === currentLocale()}
        onClick={() => {
          setBusy(true);
          setError("");
          void beforeApply()
            .then(() => {
              setLocale(locale);
              location.reload();
            })
            .catch((e) => {
              setError(String(e));
              setBusy(false);
            });
        }}
      >
        {uiText("Aplicar idioma")}
      </button>
      <small>
        {uiText("Se guarda el proyecto abierto antes de aplicar el idioma.")}
      </small>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
