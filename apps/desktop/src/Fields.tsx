import { t as uiText } from "../../../packages/i18n";
import { useEffect, useRef, useState } from "react";
import { parseMeasure } from "../../../packages/document";
export function NumberField({
  label,
  value,
  onChange,
  unit = "",
  disabled = false,
  min = -Infinity,
  max = Infinity,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  unit?: string;
  disabled?: boolean;
  min?: number;
  max?: number;
}) {
  const [text, setText] = useState(String(+value.toFixed(3)));
  const [invalid, setInvalid] = useState(false);
  const skipBlur = useRef(false);
  useEffect(() => {
    setText(String(+value.toFixed(3)));
    setInvalid(false);
  }, [value]);
  return (
    <label className="number-field">
      <span>{label}</span>
      <input
        disabled={disabled}
        aria-label={label}
        value={text}
        inputMode="decimal"
        aria-invalid={invalid}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (skipBlur.current) {
            skipBlur.current = false;
            return;
          }
          try {
            if (text === String(+value.toFixed(3))) {
              setInvalid(false);
              return;
            }
            const n = parseMeasure(text);
            if (n < min || n > max) throw Error(uiText("Valor fuera de rango"));
            onChange(n);
            setInvalid(false);
          } catch {
            setInvalid(true);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            skipBlur.current = true;
            setText(String(+value.toFixed(3)));
            setInvalid(false);
            e.currentTarget.blur();
          }
        }}
      />
      <small>{unit}</small>
    </label>
  );
}
