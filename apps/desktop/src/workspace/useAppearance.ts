import { useState, useEffect } from "react";
import { native, invoke } from "../backend";
import { accessibleAccent } from "../../../../packages/ui/appearance";
import type { Feedback } from "./useFeedback";

type Input = Pick<Feedback, "setError">;

export function useAppearance(props: Input) {
  const { setError } = props;
  const [sounds, setSounds] = useState(
    localStorage.getItem("atelier-sounds") === "true",
  );
  const [theme, setTheme] = useState(
    localStorage.getItem("atelier-theme") ?? "system",
  );
  const [uiScale, setUiScale] = useState(
    localStorage.getItem("atelier-scale") ?? "auto",
  );
  const [accent, setAccent] = useState(
    localStorage.getItem("atelier-accent") ?? "#466b54",
  );
  const [appearanceReady, setAppearanceReady] = useState(!native);
  useEffect(() => {
    localStorage.setItem("atelier-sounds", String(sounds));
  }, [sounds]);
  useEffect(() => {
    if (native)
      void invoke<{ theme: string; accent: string; scale: number } | null>(
        "appearance_read",
      )
        .then((a) => {
          if (a) {
            setTheme(a.theme);
            setAccent(a.accent);
            setUiScale(a.scale === 0 ? "auto" : String(a.scale));
          }
          setAppearanceReady(true);
        })
        .catch((e) => {
          setError(String(e));
          setAppearanceReady(true);
        });
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
      document.documentElement.style.backgroundColor = "var(--app)";
      document.documentElement.style.colorScheme =
        document.documentElement.dataset.theme;
      const colors = accessibleAccent(
        accent,
        document.documentElement.dataset.theme === "dark",
      );
      document.documentElement.style.setProperty("--accent", colors.color);
      document.documentElement.style.setProperty("--on-accent", colors.on);
      document.documentElement.style.setProperty(
        "--selected",
        `color-mix(in srgb, ${colors.color} 17%, var(--panel))`,
      );
    };
    update();
    media.addEventListener("change", update);
    localStorage.setItem("atelier-theme", theme);
    localStorage.setItem("atelier-accent", accent);
    return () => media.removeEventListener("change", update);
  }, [theme, accent]);
  useEffect(() => {
    if (native && appearanceReady)
      void invoke("appearance_save", {
        theme,
        accent,
        scale: uiScale === "auto" ? 0 : Number(uiScale),
      }).catch((e) => setError(String(e)));
  }, [theme, accent, uiScale, appearanceReady]);
  const [autoScale, setAutoScale] = useState(() =>
    innerWidth >= 1440 && innerHeight >= 900 ? 110 : 100,
  );
  const effectiveScale = uiScale === "auto" ? autoScale : Number(uiScale);
  useEffect(() => {
    const resize = () =>
      setAutoScale(innerWidth >= 1440 && innerHeight >= 900 ? 110 : 100);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    document.documentElement.style.fontSize = `${(14 * effectiveScale) / 100}px`;
    document.documentElement.style.setProperty(
      "--ui-factor",
      String(effectiveScale / 100),
    );
    localStorage.setItem("atelier-scale", uiScale);
  }, [uiScale, effectiveScale]);
  return {
    sounds,
    setSounds,
    theme,
    setTheme,
    uiScale,
    setUiScale,
    accent,
    setAccent,
    autoScale,
  };
}
export type Appearance = ReturnType<typeof useAppearance>;
