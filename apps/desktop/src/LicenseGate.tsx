import { currentLocale } from "../../../packages/i18n";
import { t as uiText } from "../../../packages/i18n";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { invoke, native } from "./backend";
interface LicenseStatus {
  active: boolean;
  device: string;
  message: string;
  license: null | { subject: string; expires_at: number; id: string };
}
function useLicense() {
  const [status, setStatus] = useState<LicenseStatus | null>(null),
    [error, setError] = useState("");
  const refresh = useCallback(async () => {
    if (!native) return;
    try {
      setStatus(await invoke("license_status"));
      setError("");
    } catch (e) {
      setStatus(null);
      setError(String(e));
    }
  }, []);
  useEffect(() => {
    void refresh();
    const changed = () => {
      void refresh();
    };
    const timer = setInterval(changed, 60000);
    window.addEventListener("atelier-license", changed);
    window.addEventListener("focus", changed);
    return () => {
      clearInterval(timer);
      window.removeEventListener("atelier-license", changed);
      window.removeEventListener("focus", changed);
    };
  }, [refresh]);
  return { status, error, refresh };
}
export function LicensePanel() {
  const { status, error: readError, refresh } = useLicense();
  const [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [copied, setCopied] = useState(false);
  if (!native)
    return (
      <p>
        {uiText(
          "La activación se gestiona en la aplicación de Windows. Las publicaciones web funcionan de forma independiente.",
        )}
      </p>
    );
  const apply = async (file: boolean) => {
    setBusy(true);
    setError("");
    try {
      if (file) await invoke("license_choose");
      else await invoke("license_activate", { text });
      setText("");
      await refresh();
      window.dispatchEvent(new Event("atelier-license"));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="license-panel">
      <h3>{uiText("Licencia de este equipo")}</h3>
      <p role="status">{status?.message ?? uiText("Comprobando licencia…")}</p>
      {status?.license && (
        <p>
          <strong>{status.license.subject}</strong>
          <br />
          {uiText("Válida hasta")}{" "}
          {new Date(status.license.expires_at * 1000).toLocaleString(
            currentLocale(),
          )}
        </p>
      )}
      {status && (
        <>
          <label>
            {uiText("Código del equipo")}
            <input
              readOnly
              value={status.device}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button
            onClick={() => {
              void navigator.clipboard
                .writeText(status.device)
                .then(() => setCopied(true))
                .catch(() =>
                  setError(uiText("Selecciona y copia el código del equipo.")),
                );
            }}
          >
            {copied
              ? uiText("Código copiado")
              : uiText("Copiar código del equipo")}
          </button>
        </>
      )}
      <p className="field-help">
        {uiText(
          "Cada licencia está firmada, dura 30 días desde su emisión y corresponde a una instalación de Windows.",
        )}
      </p>
      <div className="row">
        <button disabled={busy} onClick={() => void apply(true)}>
          {uiText("Abrir archivo de licencia…")}
        </button>
        <button disabled={busy} onClick={() => void refresh()}>
          {uiText("Comprobar estado")}
        </button>
      </div>
      <details>
        <summary>{uiText("Pegar licencia")}</summary>
        <label>
          {uiText("Contenido de la licencia")}
          <textarea
            rows={5}
            maxLength={16384}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button
          disabled={busy || !text.trim()}
          onClick={() => void apply(false)}
        >
          {uiText("Activar licencia")}
        </button>
      </details>
      {(error || readError) && <p role="alert">{error || readError}</p>}
    </section>
  );
}
export function LicenseGate({ children }: { children: ReactNode }) {
  const { status, error } = useLicense();
  const entered = useRef(false);
  if (!native) return children;
  if (status?.active) entered.current = true;
  const blocked = !status?.active;
  return (
    <>
      {entered.current && (
        <div inert={blocked} aria-hidden={blocked || undefined}>
          {children}
        </div>
      )}
      {blocked && (
        <div
          className="license-gate"
          role="dialog"
          aria-modal="true"
          aria-label={uiText("Activación de Atelier 3D")}
        >
          <main>
            <h1>{uiText("Atelier 3D")}</h1>
            <p>{uiText("Activación local")}</p>
            <LicensePanel />
            {error && <p role="alert">{error}</p>}
            {entered.current && (
              <p>
                {uiText(
                  "El proyecto sigue abierto. Los guardados de recuperación permanecen disponibles mientras renuevas la licencia.",
                )}
              </p>
            )}
          </main>
        </div>
      )}
    </>
  );
}
