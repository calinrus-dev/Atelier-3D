import { t as uiText } from "../../../packages/i18n";
import { createRoot } from "react-dom/client";
import { setLocale, locales, applyLanguageFont } from "../../../packages/i18n";
import { validateProject } from "../../../packages/document";
import { AssetCache, sha256 } from "../../../packages/scene-core";
import { readPublishedOffer } from "../../../packages/document/client-choice";
import { Configurator } from "../../../packages/viewer-runtime/Configurator";
import "../../../packages/ui/style.css";
import "../../../packages/ui/studio.css";
const root = createRoot(document.getElementById("root")!);
const base = new URL("./", location.href);
fetch(new URL("manifest.json", base))
  .then((r) => {
    if (!r.ok) throw Error(uiText("No se encuentra manifest.json"));
    return r.json();
  })
  .then(async (m) => {
    if (m.format !== "atelier-publication" || m.version !== 1)
      throw Error(uiText("Publicación no compatible"));
    if (m.locale && Object.hasOwn(locales, m.locale)) {
      setLocale(m.locale);
      applyLanguageFont();
    }
    const scene = validateProject(m.scene);
    const offer = await readPublishedOffer(scene, m.offer);
    const cache = new AssetCache(async (h) => {
      const r = await fetch(new URL(`assets/${h}.glb`, base));
      if (!r.ok) throw Error(uiText("Falta un modelo publicado"));
      const bytes = await r.arrayBuffer();
      if (offer && (await sha256(bytes)) !== h)
        throw Error(
          uiText("El recurso no coincide con la propuesta publicada."),
        );
      return bytes;
    });
    document.documentElement.dataset.theme =
      new URLSearchParams(location.search).get("theme") === "dark"
        ? "dark"
        : "light";
    root.render(
      <Configurator
        scene={scene}
        cache={cache}
        title={m.title}
        ar={m.ar}
        offer={offer}
      />,
    );
    window.addEventListener(
      "pagehide",
      () => {
        void cache.dispose();
      },
      { once: true },
    );
  })
  .catch((e) =>
    root.render(
      <main className="empty">
        <img
          src={new URL("poster.png", base).href}
          alt={uiText("Vista previa de la escena")}
        />
        <p role="alert">{String(e)}</p>
      </main>,
    ),
  );
