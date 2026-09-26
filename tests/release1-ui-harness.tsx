import { useState } from "react";
import { createRoot } from "react-dom/client";
import { DialogBox } from "../apps/desktop/src/EditorChrome";
import { FilmPanel } from "../apps/desktop/src/FilmPanel";
import { makeShot } from "../packages/document/film";
import type { Project } from "../packages/document";
import type { AssetCache } from "../packages/scene-core";
import "../apps/desktop/src/workspace.css";
import "../packages/ui/studio.css";

export function showFilm(initial: Project, cache: AssetCache) {
  let current = structuredClone(initial),
    exports = 0;
  current.film = {
    shots: [
      { ...makeShot(null, "static", "General"), duration: 4 },
      { ...makeShot(null, "static", "Detalle"), duration: 3 },
    ],
  };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  function Preview() {
    const [doc, setDoc] = useState(current);
    return (
      <DialogBox
        title="Secuencia de vídeo"
        description="Editar y revisar planos"
        open
        onClose={() => {}}
      >
        <FilmPanel
          document={doc}
          cache={cache}
          camera={doc.camera}
          aspect={16 / 9}
          onChange={(shots) => {
            current = { ...doc, film: { ...doc.film, shots } };
            setDoc(current);
          }}
          onExport={() => exports++}
        />
      </DialogBox>
    );
  }
  root.render(<Preview />);
  return {
    getDocument: () => current,
    getExports: () => exports,
    close: () => {
      root.unmount();
      host.remove();
    },
  };
}
