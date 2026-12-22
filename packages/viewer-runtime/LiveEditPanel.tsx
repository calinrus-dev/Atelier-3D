import { useEffect, useMemo, useRef, useState } from "react";
import type { Object3D } from "three";
import { t as uiText } from "../i18n";
import type { Project } from "../document";
import {
  LIVE_COLORS,
  liveFinishesFor,
  liveParts,
  liveTarget,
  type LiveEditAction,
} from "../scene-core/live-edit";
import type { LiveHistory } from "./xr-panel";

/** The native picker streams values while dragging: preview those locally and
 * commit one step when it settles, which only the DOM "change" event tells. */
function CustomColor({ onCommit }: { onCommit: (color: string) => void }) {
  const [value, setValue] = useState("#b5a48c");
  const input = useRef<HTMLInputElement>(null),
    commit = useRef(onCommit);
  commit.current = onCommit;
  useEffect(() => {
    const element = input.current!;
    const settled = () => commit.current(element.value);
    element.addEventListener("change", settled);
    return () => element.removeEventListener("change", settled);
  }, []);
  return (
    <input
      ref={input}
      type="color"
      aria-label={uiText("Color a medida")}
      title={uiText("Color a medida")}
      value={value}
      onChange={(e) => setValue(e.target.value)}
    />
  );
}

/** The headset's tools on screen: same actions, same rules, same history. */
export function LiveEditPanel({
  doc,
  selected,
  part,
  map,
  history,
  error,
  onPart,
  onEdit,
}: {
  doc: Project;
  selected: string;
  /** Undefined dresses the whole piece. */
  part?: string;
  map: Map<string, Object3D>;
  history: LiveHistory;
  error?: string;
  onPart: (key: string | undefined) => void;
  onEdit: (action: LiveEditAction) => void;
}) {
  const target = useMemo(
    () => liveTarget(doc, selected, map),
    [doc, selected, map],
  );
  const parts = useMemo(
    () => (target ? liveParts(doc, target.id, map) : []),
    [doc, target, map],
  );
  const active = parts.some((p) => p.key === part) ? part : undefined;
  if (!target || !parts.length) return null;
  const scope = active ? { part: active } : {};
  const id = target.id;
  return (
    <>
      {parts.length > 1 && (
        <fieldset>
          <legend>{uiText("Qué cambiar")}</legend>
          <div className="live-edit-row">
            {parts.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={active === p.key}
                onClick={() => onPart(p.key)}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={!active}
              onClick={() => onPart(undefined)}
            >
              {uiText("Toda la pieza")}
            </button>
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend>{uiText("Acabados")}</legend>
        <div className="live-finishes">
          {liveFinishesFor(target.kind).map((f) => (
            <button
              key={f.id}
              type="button"
              title={uiText(f.label)}
              onClick={() =>
                onEdit({ kind: "finish", nodeId: id, finishId: f.id, ...scope })
              }
            >
              <span style={{ background: f.swatch }} />
              {uiText(f.label)}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{uiText("Color")}</legend>
        <div className="live-colors">
          {LIVE_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={uiText("Color {0}", [color])}
              title={color}
              style={{ background: color }}
              onClick={() =>
                onEdit({ kind: "color", nodeId: id, color, ...scope })
              }
            />
          ))}
          <CustomColor
            onCommit={(color) =>
              onEdit({ kind: "color", nodeId: id, color, ...scope })
            }
          />
        </div>
      </fieldset>
      {target.movable && (
        <fieldset>
          <legend>{uiText("Girar")}</legend>
          <div className="live-edit-row">
            {[45, 15, -15, -45].map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() =>
                  onEdit({ kind: "rotate", nodeId: id, deltaDegrees: deg })
                }
              >
                {deg > 0 ? "↺" : "↻"} {Math.abs(deg)}°
              </button>
            ))}
            <button
              type="button"
              onClick={() => onEdit({ kind: "hide", nodeId: id })}
            >
              {uiText("Ocultar pieza")}
            </button>
          </div>
        </fieldset>
      )}
      <div className="live-edit-row live-history">
        <button
          type="button"
          onClick={() => onEdit({ kind: "restore", nodeId: id, ...scope })}
        >
          {uiText("Volver al acabado original")}
        </button>
        <button
          type="button"
          disabled={!history.canUndo}
          onClick={history.undo}
        >
          {uiText("Deshacer")}
        </button>
        <button
          type="button"
          disabled={!history.canRedo}
          onClick={history.redo}
        >
          {uiText("Rehacer")}
        </button>
      </div>
      {error && <small role="status">{error}</small>}
    </>
  );
}

/** Ctrl/Cmd+Z and Ctrl+Y or Ctrl+Shift+Z for a visit, outside text fields. */
export function useHistoryKeys(history: LiveHistory) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input:not([type=color]), textarea, select")
      )
        return;
      const letter = e.key.toLowerCase();
      const redo = letter === "y" || (letter === "z" && e.shiftKey);
      if (!redo && letter !== "z") return;
      e.preventDefault();
      if (redo) history.redo();
      else history.undo();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [history]);
}
