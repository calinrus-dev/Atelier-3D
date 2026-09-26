export interface GamepadSettings {
  enabled: boolean;
  deadzone: number;
  sensitivity: number;
  invertY: boolean;
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  interact: number;
  variant: number;
  cancel: number;
  pause: number;
}
export const defaultGamepad: GamepadSettings = {
  enabled: true,
  deadzone: 0.18,
  sensitivity: 1,
  invertY: false,
  moveX: 0,
  moveY: 1,
  lookX: 2,
  lookY: 3,
  interact: 0,
  variant: 2,
  cancel: 1,
  pause: 9,
};
export function gamepadSettings(value: unknown): GamepadSettings {
  const v = (
      value && typeof value === "object" ? value : {}
    ) as Partial<GamepadSettings>,
    result = { ...defaultGamepad };
  for (const key of [
    "moveX",
    "moveY",
    "lookX",
    "lookY",
    "interact",
    "variant",
    "cancel",
    "pause",
  ] as const) {
    const n = v[key];
    if (Number.isInteger(n) && n! >= 0 && n! <= 31) result[key] = n!;
  }
  if (typeof v.enabled === "boolean") result.enabled = v.enabled;
  if (typeof v.invertY === "boolean") result.invertY = v.invertY;
  if (Number.isFinite(v.deadzone))
    result.deadzone = Math.max(0.05, Math.min(0.4, v.deadzone!));
  if (Number.isFinite(v.sensitivity))
    result.sensitivity = Math.max(0.25, Math.min(3, v.sensitivity!));
  return result;
}
export type PadLike = Pick<
  Gamepad,
  "id" | "index" | "connected" | "mapping" | "axes" | "buttons"
>;
export function radialStick(x: number, y: number, deadzone: number) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return [0, 0] as const;
  const length = Math.hypot(x, y);
  if (length <= deadzone) return [0, 0] as const;
  const strength = (Math.min(1, length) - deadzone) / (1 - deadzone);
  return [(x / length) * strength, (y / length) * strength] as const;
}
export interface PadSample {
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  speed: number;
  actions: string[];
  paused: boolean;
  connected: boolean;
}
const empty = (connected = false, paused = false): PadSample => ({
  moveX: 0,
  moveY: 0,
  lookX: 0,
  lookY: 0,
  speed: 1,
  actions: [],
  paused,
  connected,
});
/** Neutral re-arm prevents held sticks/buttons from moving the camera after a dialog or reconnect. */
export class GamepadReader {
  private identity = "";
  private previous = new Set<number>();
  private armed = false;
  private paused = false;
  reset() {
    this.identity = "";
    this.previous.clear();
    this.armed = false;
    this.paused = false;
  }
  read(
    pad: PadLike | null | undefined,
    settings: GamepadSettings,
    active = true,
  ): PadSample {
    if (
      !active ||
      !settings.enabled ||
      !pad?.connected ||
      pad.mapping === "xr-standard"
    ) {
      this.reset();
      return empty();
    }
    const identity = pad.id + ":" + pad.index;
    if (identity !== this.identity) {
      this.reset();
      this.identity = identity;
    }
    const buttons = new Set(
      pad.buttons.flatMap((b, i) => (b.pressed || b.value > 0.55 ? [i] : [])),
    );
    const [mx, my] = radialStick(
        pad.axes[settings.moveX] ?? 0,
        pad.axes[settings.moveY] ?? 0,
        settings.deadzone,
      ),
      [lx, ly] = radialStick(
        pad.axes[settings.lookX] ?? 0,
        pad.axes[settings.lookY] ?? 0,
        settings.deadzone,
      );
    if (!this.armed) {
      this.armed = buttons.size === 0 && !mx && !my && !lx && !ly;
      this.previous = buttons;
      return empty(true, this.paused);
    }
    const pressed = (index: number) =>
      buttons.has(index) && !this.previous.has(index);
    const actions: string[] = [];
    if (pressed(settings.pause)) {
      this.paused = !this.paused;
      actions.push(this.paused ? "pause" : "resume");
    }
    if (!this.paused) {
      for (const [index, action] of [
        [settings.interact, "interact"],
        [settings.variant, "variant"],
        [settings.cancel, "cancel"],
        [4, "previous-view"],
        [5, "next-view"],
        [12, "previous-option"],
        [13, "next-option"],
        [14, "previous-variant"],
        [15, "variant"],
      ] as const)
        if (pressed(index)) actions.push(action);
    }
    this.previous = buttons;
    if (this.paused) return { ...empty(true, true), actions };
    const trigger = (i: number) =>
      Math.max(0, Math.min(1, pad.buttons[i]?.value ?? 0));
    return {
      moveX: mx,
      moveY: my,
      lookX: lx * Math.abs(lx) * settings.sensitivity,
      lookY:
        ly * Math.abs(ly) * settings.sensitivity * (settings.invertY ? -1 : 1),
      speed: 1 + 0.7 * trigger(7) - 0.65 * trigger(6),
      actions,
      paused: false,
      connected: true,
    };
  }
}
