import { t as uiText } from "../../../packages/i18n";
import { useEffect, useState } from "react";
import type { Project } from "../../../packages/document";
import { invoke, native, saveOutput } from "./backend";

export function PublishedLinkPanel({ doc }: { doc: Project }) {
  const [url, setUrl] = useState(""),
    [qr, setQR] = useState(""),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setQR("");
    setError("");
    setMessage("");
    if (!url.trim()) return;
    void (async () => {
      const address = new URL(url.trim());
      if (address.protocol !== "https:" || address.username || address.password)
        throw Error(uiText("Introduce un enlace HTTPS sin credenciales."));
      if (["localhost", "127.0.0.1", "[::1]"].includes(address.hostname))
        throw Error(
          uiText(
            "Usa la dirección publicada: localhost solo abre este ordenador.",
          ),
        );
      if (address.href.length > 2000)
        throw Error(uiText("El enlace es demasiado largo para el QR."));
      const { toDataURL } = await import("qrcode");
      const image = await toDataURL(address.href, {
        width: 512,
        margin: 4,
        errorCorrectionLevel: "M",
        color: { dark: "#14231cff", light: "#ffffffff" },
      });
      if (active) setQR(image);
    })().catch((e) => {
      if (active) setError(e instanceof Error ? e.message : String(e));
    });
    return () => {
      active = false;
    };
  }, [url]);
  return (
    <div className="published-link">
      <label>
        {uiText("Dirección de la publicación")}
        <input
          type="url"
          value={url}
          placeholder="https://…"
          maxLength={2000}
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      <p>
        {uiText(
          "Después de alojar el paquete web, introduce su dirección. El QR abre ese enlace; la disponibilidad y las funciones inmersivas dependen del navegador y del dispositivo.",
        )}
      </p>
      {qr && (
        <img
          src={qr}
          width="256"
          height="256"
          alt={uiText("Código QR de la publicación")}
        />
      )}
      <div className="budget-footer">
        <span role="status">{message}</span>
        <button
          className="primary"
          disabled={!qr || busy}
          onClick={() => {
            setBusy(true);
            setError("");
            void (async () => {
              const bytes = Uint8Array.from(atob(qr.split(",")[1]), (c) =>
                c.charCodeAt(0),
              );
              const output = await saveOutput("png", bytes);
              if (native)
                await invoke("output_record", {
                  item: {
                    projectId: doc.id,
                    room: "Proyecto",
                    kind: "png",
                    name: uiText("QR · {0}", [doc.name]),
                    path: output.path,
                    exportId: output.id,
                  },
                });
              setMessage(
                native
                  ? uiText("QR guardado en el historial de exportaciones.")
                  : uiText("QR descargado."),
              );
            })()
              .catch((e) => setError(String(e)))
              .finally(() => setBusy(false));
          }}
        >
          {uiText("Guardar QR")}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
