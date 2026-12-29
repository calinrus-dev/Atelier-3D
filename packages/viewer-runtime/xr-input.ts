type InputSource = Pick<
  XRInputSource,
  "hand" | "profiles" | "targetRayMode" | "gamepad"
>;
export type XRInputKind = "controller" | "hand" | "gaze";

/** Quest Browser gives bare hands an "xr-standard" gamepad too, so the mapping
 * cannot tell them apart. The profile still does without joint access. */
export function xrInputKind(source: InputSource): XRInputKind {
  if (source.hand || source.profiles.some((p) => /(^|-)hand(-|$)/.test(p)))
    return "hand";
  return source.targetRayMode === "gaze" ? "gaze" : "controller";
}

/** Sources polled every frame; the others press through "select" events.
 * Hands with a gamepad are polled: their pinch is button 0. */
export const readsButtons = (source: InputSource) =>
  source.gamepad?.mapping === "xr-standard" && xrInputKind(source) !== "gaze";

/** Button 4 is A / X, or the menu gesture of a hand. Button 5 is B / Y on a
 * controller, but a thumb swipe on a hand, which is easy to do by accident. */
export function xrShortcut(
  source: InputSource,
  button: number,
): "menu" | "undo" | null {
  if (!readsButtons(source)) return null;
  if (button === 4) return "menu";
  return button === 5 && xrInputKind(source) === "controller" ? "undo" : null;
}
