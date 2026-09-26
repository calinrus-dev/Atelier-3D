import { t as uiText } from "../../../packages/i18n";
import { useState, useRef, useEffect } from "react";
export interface EditorAction {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  disabled?: boolean;
  run: () => void | Promise<void>;
}
declare global {
  interface Window {
    atelierCommands?: {
      list: () => { id: string; label: string; enabled: boolean }[];
      execute: (id: string) => Promise<void>;
    };
  }
}
/** Intentionally finite UI actions. No script, file path or command text is accepted. */
export function useCommandAPI(actions: EditorAction[]) {
  const current = useRef(actions);
  current.current = actions;
  useEffect(() => {
    const api = Object.freeze({
      list: () =>
        current.current.map((a) => ({
          id: a.id,
          label: a.label,
          enabled: !a.disabled,
        })),
      execute: async (id: string) => {
        const action = current.current.find((a) => a.id === id);
        if (!action || action.disabled)
          throw Error(uiText("Acción no disponible en este contexto"));
        await action.run();
      },
    });
    window.atelierCommands = api;
    return () => {
      if (window.atelierCommands === api) delete window.atelierCommands;
    };
  }, []);
}
export function ActionPalette({
  actions,
  onClose,
  onError,
}: {
  actions: EditorAction[];
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const [query, setQuery] = useState(""),
    [index, setIndex] = useState(0);
  const list = actions.filter((a) =>
    `${a.label} ${a.group}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .includes(
        query
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase(),
      ),
  );
  useEffect(() => {
    document
      .getElementById(`action-${list[index]?.id}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [index, query]);
  const execute = (a: EditorAction) => {
    if (a.disabled) return;
    onClose();
    Promise.resolve()
      .then(a.run)
      .catch((e) => onError(String(e)));
  };
  return (
    <div className="action-palette">
      <input
        autoFocus
        aria-label={uiText("Buscar una acción")}
        role="combobox"
        aria-expanded="true"
        aria-controls="action-results"
        aria-activedescendant={
          list[index] ? `action-${list[index].id}` : undefined
        }
        placeholder={uiText("Buscar una acción…")}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setIndex((i) =>
              Math.max(
                0,
                Math.min(list.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)),
              ),
            );
          }
          if (e.key === "Enter" && list[index]) {
            e.preventDefault();
            execute(list[index]);
          }
        }}
      />
      <div id="action-results" role="listbox">
        {list.map((a, i) => (
          <button
            id={`action-${a.id}`}
            key={a.id}
            role="option"
            aria-selected={index === i}
            disabled={a.disabled}
            onMouseEnter={() => setIndex(i)}
            onClick={() => execute(a)}
          >
            <span>
              {a.label}
              <small>{a.group}</small>
            </span>
            <kbd>{a.shortcut}</kbd>
          </button>
        ))}
      </div>
      {!list.length && <p>{uiText("No hay acciones que coincidan.")}</p>}
    </div>
  );
}
