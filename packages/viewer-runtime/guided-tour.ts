import { useCallback, useEffect, useRef, useState } from "react";
import type { SavedView } from "./PlanNavigator";

export const TOUR_STEP_MS = 5200;
/** Play the saved cameras in order until the visitor takes the wheel. */
export function useGuidedTour(
  views: readonly SavedView[],
  activeId: string | null | undefined,
  go: (view: SavedView) => void,
) {
  const [playing, setPlaying] = useState(false);
  const latest = useRef({ views, activeId, go });
  latest.current = { views, activeId, go };
  const index = useRef(-1);
  const step = useCallback(() => {
    const { views, go } = latest.current;
    if (!views.length) return;
    index.current = (index.current + 1) % views.length;
    go(views[index.current]);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(step, TOUR_STEP_MS);
    const stop = (event: Event) => {
      // Its own button toggles it; everything else means "let me look".
      if (
        event.target instanceof Element &&
        event.target.closest("[data-guided-tour]")
      )
        return;
      setPlaying(false);
    };
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("wheel", stop, { capture: true, passive: true });
    window.addEventListener("keydown", stop, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("wheel", stop, true);
      window.removeEventListener("keydown", stop, true);
    };
  }, [playing, step]);
  const toggle = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    const { views, activeId } = latest.current;
    index.current = views.findIndex((v) => v.id === activeId);
    setPlaying(true);
    step();
  }, [playing, step]);
  return { playing: playing && views.length > 1, toggle };
}
