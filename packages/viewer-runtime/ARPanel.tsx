import { t as uiText } from "../i18n";
import { useEffect, useState } from "react";
import type { ARModel } from "../export-core/ar";

export function ARPanel({ models }: { models: ARModel[] }) {
  const [id, setId] = useState(
    new URLSearchParams(location.search).get("ar") ?? models[0]?.id ?? "",
  );
  const [qr, setQR] = useState(""),
    [message, setMessage] = useState("");
  const model = models.find((m) => m.id === id) ?? models[0];
  const safe =
    model &&
    /^ar\/[a-f0-9]{64}\.glb$/.test(model.glb) &&
    /^ar\/[a-f0-9]{64}\.usdz$/.test(model.usdz);
  const base = new URL("./", location.href);
  const remote =
    location.protocol === "https:" &&
    !["localhost", "127.0.0.1"].includes(location.hostname);
  useEffect(() => {
    let active = true;
    setQR("");
    if (model && remote) {
      const url = new URL(location.href);
      url.searchParams.set("ar", model.id);
      void import("qrcode")
        .then((q) => q.toDataURL(url.href, { margin: 2, width: 180 }))
        .then((data) => {
          if (active) setQR(data);
        })
        .catch(() => {
          if (active) setMessage(uiText("No se pudo generar el QR."));
        });
    }
    return () => {
      active = false;
    };
  }, [model?.id, remote]);
  if (!safe) return null;
  const glb = new URL(model.glb, base).href,
    usdz = new URL(model.usdz, base).href;
  return (
    <section className="ar-panel">
      <h3>{uiText("Ver en mi espacio")}</h3>
      <label>
        {uiText("Pieza")}
        <select value={model.id} onChange={(e) => setId(e.target.value)}>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <small>
        {model.dimensions.map((n) => (n * 100).toFixed(1)).join(" × ")}{" "}
        {uiText("cm · ancho × alto × fondo")}
      </small>
      <button
        onClick={() => {
          void import("./ar")
            .then((m) => m.enterObjectAR(glb))
            .catch((e) => setMessage(String(e)));
        }}
      >
        {uiText("Colocar con la cámara")}
      </button>
      <a rel="ar" href={`${usdz}#allowsContentScaling=0`}>
        <img
          src={new URL("poster.png", base).href}
          alt={uiText("Abrir en Quick Look")}
        />
        {uiText("Abrir en iPhone o iPad")}
      </a>
      {remote && (
        <a
          href={`intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(glb)}&mode=ar_preferred&resizable=false#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(glb)};end;`}
        >
          {uiText("Abrir en Android")}
        </a>
      )}
      {qr ? (
        <img
          className="ar-qr"
          src={qr}
          alt={uiText("QR de {0}", [model.name])}
        />
      ) : (
        <small>
          {uiText(
            "El QR estará disponible al alojar esta publicación en HTTPS.",
          )}
        </small>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
