import { t as uiText } from "../i18n";
import { useEffect, useState } from "react";
const tones = [
  "#e7e2d5",
  "#c9bba4",
  "#9e8265",
  "#6b7966",
  "#3f5956",
  "#454950",
  "#c5846e",
  "#bfa665",
  "#263331",
  "#ece9e1",
];
export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value),
    [recent, setRecent] = useState<string[]>(() => {
      try {
        return JSON.parse(localStorage.getItem("atelier-recent-colors") ?? "[]")
          .filter((s: string) => /^#[\da-f]{6}$/i.test(s))
          .slice(0, 8);
      } catch {
        return [];
      }
    });
  useEffect(() => setText(value), [value]);
  const apply = (v: string) => {
    if (!/^#[\da-f]{6}$/i.test(v)) {
      setText(value);
      return;
    }
    onChange(v);
    const colors = [v, ...recent.filter((c) => c !== v)].slice(0, 8);
    setRecent(colors);
    localStorage.setItem("atelier-recent-colors", JSON.stringify(colors));
  };
  return (
    <div className="color-picker-field">
      <span>{label}</span>
      <div className="color-value">
        <input
          type="color"
          aria-label={label}
          value={value}
          onChange={(e) => apply(e.target.value)}
        />
        <input
          aria-label={uiText("{0} hexadecimal", [label])}
          value={text}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            if (text !== value) apply(text);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setText(value);
          }}
        />
      </div>
      <div className="material-colors">
        {[...new Set([...tones, ...recent])].map((c) => (
          <button
            key={c}
            aria-label={uiText("Elegir {0}", [c])}
            title={c}
            aria-pressed={value.toLowerCase() === c.toLowerCase()}
            style={{ background: c }}
            onClick={() => apply(c)}
          />
        ))}
      </div>
    </div>
  );
}
