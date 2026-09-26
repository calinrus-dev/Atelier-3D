import { t as uiText } from "../../../packages/i18n";
import { useEffect, useState } from "react";
export function LegalNotices() {
  const [sections, setSections] = useState<string[]>([]),
    [open, setOpen] = useState(false),
    [index, setIndex] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    if (!open || sections.length) return;
    let active = true;
    void Promise.all([
      import("../../../docs/THIRD_PARTY_NOTICES.txt?raw"),
      import("../../../public/fonts/OFL.txt?raw"),
      import("../../../public/asset-credits.txt?raw"),
      import("../../../public/fonts/OFL-CJK.txt?raw"),
      import("../../../public/fonts/OFL-Devanagari.txt?raw"),
    ])
      .then((parts) => {
        if (active)
          setSections([
            ...parts[0].default
              .split(/={70}\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean),
            "Noto Sans · SIL Open Font License\n" + parts[1].default,
            "Recursos gráficos\n" + parts[2].default,
            "Noto Sans CJK · SIL Open Font License\n" + parts[3].default,
            "Noto Sans Devanagari · SIL Open Font License\n" + parts[4].default,
          ]);
      })
      .catch(() => {
        if (active)
          setError(uiText("No se pudieron cargar los avisos de terceros."));
      });
    return () => {
      active = false;
    };
  }, [open, sections.length]);
  return (
    <details
      className="legal-notices"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>{uiText("Avisos de terceros")}</summary>
      {open && (
        <>
          {sections.length ? (
            <>
              <label>
                {uiText("Componente")}
                <select
                  value={index}
                  onChange={(e) => setIndex(Number(e.target.value))}
                >
                  {sections.map((s, i) => (
                    <option key={i} value={i}>
                      {s.split("\n")[0].slice(0, 160)}
                    </option>
                  ))}
                </select>
              </label>
              <pre tabIndex={0}>{sections[index]}</pre>
            </>
          ) : (
            <p>{error || uiText("Cargando avisos…")}</p>
          )}
        </>
      )}
    </details>
  );
}
