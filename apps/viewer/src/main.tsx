import { createRoot } from "react-dom/client";
import { validateProject } from "../../../packages/document";
import { AssetCache } from "../../../packages/scene-core";
import { Configurator } from "../../../packages/viewer-runtime/Configurator";
import "../../../packages/ui/style.css";
import "../../../packages/ui/studio.css";
const root = createRoot(document.getElementById("root")!);
const base = new URL("./", location.href);
fetch(new URL("manifest.json", base))
  .then((r) => {
    if (!r.ok) throw Error("No se encuentra manifest.json");
    return r.json();
  })
  .then((m) => {
    if (m.format !== "atelier-publication" || m.version !== 1)
      throw Error("Publicación no compatible");
    const scene = validateProject(m.scene);
    const cache = new AssetCache(async (h) => {
      const r = await fetch(new URL(`assets/${h}.glb`, base));
      if (!r.ok) throw Error("Falta un modelo publicado");
      return r.arrayBuffer();
    });
    document.documentElement.dataset.theme =
      new URLSearchParams(location.search).get("theme") === "dark"
        ? "dark"
        : "light";
    root.render(
      <Configurator scene={scene} cache={cache} title={m.title} ar={m.ar} />,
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
          alt="Vista previa de la escena"
        />
        <p role="alert">{String(e)}</p>
      </main>,
    ),
  );
