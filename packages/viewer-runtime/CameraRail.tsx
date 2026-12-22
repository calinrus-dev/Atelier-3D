import { useEffect } from "react";
import { t as uiText } from "../i18n";
import { inputOwnsKeyboard } from "./interaction";
import type { SavedView } from "./PlanNavigator";

/** One-click camera bar with 1–9 hotkeys and previous/next cycling. */
export function CameraRail({
  views,
  activeId,
  onSelect,
  playing = false,
  onPlay,
  disabled = false,
}: {
  views: readonly SavedView[];
  activeId?: string | null;
  onSelect: (view: SavedView) => void;
  playing?: boolean;
  onPlay?: () => void;
  disabled?: boolean;
}) {
  useEffect(() => {
    if (!views.length || disabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
      if (inputOwnsKeyboard(document.activeElement)) return;
      if (
        document.querySelector(
          '[role="dialog"], .command-popover, .context-menu',
        )
      )
        return;
      if (event.key >= "1" && event.key <= "9") {
        const index = Number(event.key) - 1;
        const target = views[index];
        if (!target) return;
        event.preventDefault();
        onSelect(target);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [views, onSelect, disabled]);

  if (!views.length) return null;

  const activeIndex = views.findIndex((v) => v.id === activeId);
  const step = (delta: number) => {
    const next =
      activeIndex < 0
        ? delta > 0
          ? 0
          : views.length - 1
        : (activeIndex + delta + views.length) % views.length;
    onSelect(views[next]);
  };

  return (
    <nav
      className="camera-rail"
      aria-label={uiText("Cámaras de la escena")}
      inert={disabled}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {views.length > 1 && onPlay && (
        <button
          type="button"
          data-guided-tour
          className="camera-rail-step"
          aria-pressed={playing}
          aria-label={
            playing
              ? uiText("Detener recorrido guiado")
              : uiText("Recorrido guiado")
          }
          title={
            playing
              ? uiText("Detener recorrido guiado")
              : uiText("Recorrido guiado")
          }
          onClick={onPlay}
        >
          {playing ? "❚❚" : "▶"}
        </button>
      )}
      {views.length > 1 && (
        <button
          type="button"
          className="camera-rail-step"
          aria-label={uiText("Cámara anterior")}
          title={uiText("Cámara anterior")}
          onClick={() => step(-1)}
        >
          ‹
        </button>
      )}
      <div className="camera-rail-items">
        {views.map((view, index) => (
          <button
            key={view.id}
            type="button"
            className="camera-rail-item"
            aria-pressed={activeId === view.id}
            title={index < 9 ? `${view.name} (${index + 1})` : view.name}
            onClick={() => onSelect(view)}
          >
            {index < 9 && <span className="camera-rail-key">{index + 1}</span>}
            <span>{view.name}</span>
          </button>
        ))}
      </div>
      {views.length > 1 && (
        <button
          type="button"
          className="camera-rail-step"
          aria-label={uiText("Cámara siguiente")}
          title={uiText("Cámara siguiente")}
          onClick={() => step(1)}
        >
          ›
        </button>
      )}
    </nav>
  );
}
