import type { Object3D } from "three";
import type { Behavior } from "../document/behavior";
import { applyBehaviors } from "./behaviors";

type State = { target: boolean; from: number; value: number; started: number };
/** Stateful easing is restricted to live interaction; exports still sample explicit times. */
export class BehaviorPlayback {
  private states = new Map<string, State>();
  private spins = new Map<string, { angle: number; last: number }>();
  clear() {
    this.states.clear();
    this.spins.clear();
  }
  update(
    root: Object3D,
    time: number,
    overrides: Map<string, boolean>,
    reducedMotion = false,
  ) {
    const progress = new Map<string, number>();
    let animating = false;
    root.traverse((o) => {
      const b = o.userData.atelierBehavior as Behavior | undefined,
        id = o.userData.atelierId as string | undefined;
      if (!b || !id || !b.enabled || b.loop || b.kind === "switch") return;
      const target = overrides.get(id) ?? b.active;
      if (b.kind === "spin") {
        const spin = this.spins.get(id) ?? { angle: 0, last: time };
        if (target && !reducedMotion)
          spin.angle +=
            (Math.max(0, time - spin.last) * b.amount * Math.PI) / 30;
        spin.last = time;
        this.spins.set(id, spin);
        progress.set(id, spin.angle);
        if (target && !reducedMotion) animating = true;
        return;
      }
      let state = this.states.get(id);
      if (!state) {
        state = {
          target: b.active,
          from: b.active ? 1 : 0,
          value: b.active ? 1 : 0,
          started: time,
        };
        this.states.set(id, state);
      }
      if (state.target !== target) {
        state.from = state.value;
        state.target = target;
        state.started = time;
      }
      const fraction = reducedMotion
        ? 1
        : Math.min(
            1,
            Math.max(0, (time - state.started) / (b.duration ?? 0.45)),
          );
      const smooth = fraction * fraction * (3 - 2 * fraction);
      state.value = state.from + ((target ? 1 : 0) - state.from) * smooth;
      progress.set(id, state.value);
      if (Math.abs(state.value - (target ? 1 : 0)) > 0.0001) animating = true;
    });
    applyBehaviors(root, time, overrides, progress);
    return animating;
  }
}
