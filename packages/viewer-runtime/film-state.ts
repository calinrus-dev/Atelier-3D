import { t as uiText } from "../i18n";
import { Light, Mesh, MeshStandardMaterial, type Material } from "three";
import type { Project } from "../document";
import type { Shot, FilmEvent } from "../document/film";
import { applyMaterial, type buildScene } from "../scene-core";
import { applyBehaviors } from "../scene-core/behaviors";
type Built = Awaited<ReturnType<typeof buildScene>>;
type Timed = { time: number; event: FilmEvent };
const smooth = (t: number) => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};
export function compileEvents(shots: readonly Shot[], doc: Project) {
  let start = 0;
  const result: Timed[] = [];
  for (const shot of shots.filter((s) => s.enabled)) {
    for (const event of shot.events ?? []) {
      if (event.at > shot.duration)
        throw Error(
          uiText("El evento de «{0}» está fuera de su duración.", [shot.name]),
        );
      if (
        event.kind === "variant" &&
        !doc.options.some(
          (o) =>
            o.id === event.optionId &&
            o.values.some((v) => v.id === event.valueId),
        )
      )
        throw Error(uiText("La variante de «{0}» ya no existe.", [shot.name]));
      if (
        event.kind === "light" &&
        !doc.lights?.some((l) => l.id === event.lightId)
      )
        throw Error(uiText("La luminaria de «{0}» ya no existe.", [shot.name]));
      if (
        event.kind === "behavior" &&
        !doc.nodes.some((n) => n.id === event.nodeId && n.behavior?.enabled)
      )
        throw Error(
          uiText("La interacción de «{0}» ya no existe.", [shot.name]),
        );
      result.push({ time: start + event.at, event });
    }
    start += shot.duration;
  }
  return result.sort((a, b) => a.time - b.time);
}
export function sampleBehaviorEvents(
  events: Timed[],
  time: number,
  id: string,
  initial: boolean,
  duration = 0.45,
) {
  let from = initial ? 1 : 0,
    target = initial ? 1 : 0,
    start = 0,
    seconds = duration;
  for (const item of events) {
    const e = item.event;
    if (item.time > time) break;
    if (e.kind !== "behavior" || e.nodeId !== id) continue;
    from =
      seconds === 0
        ? target
        : from + (target - from) * smooth((item.time - start) / seconds);
    start = item.time;
    target = e.active ? 1 : 0;
    seconds = e.duration ?? duration;
  }
  return {
    active: !!target,
    progress:
      seconds === 0
        ? target
        : from + (target - from) * smooth((time - start) / seconds),
  };
}
export function sampleSpinEvents(
  events: Timed[],
  time: number,
  id: string,
  initial: boolean,
  rpm: number,
) {
  let start = 0,
    active = initial,
    angle = 0;
  for (const { event, time: at } of events) {
    if (at > time) break;
    if (event.kind !== "behavior" || event.nodeId !== id) continue;
    if (active) angle += ((at - start) * rpm * Math.PI) / 30;
    start = at;
    active = event.active;
  }
  if (active) angle += ((time - start) * rpm * Math.PI) / 30;
  return angle;
}
/** Re-sampling an earlier frame reconstructs state from the document, never from the previous frame. */
export class FilmState {
  readonly events: Timed[];
  readonly behaviors = new Map<string, boolean>();
  readonly progress = new Map<string, number>();
  private materials = new Map<
    Mesh,
    { base: Material[]; working: Material[]; array: boolean }
  >();
  private lights = new Map<Light, { visible: boolean; intensity: number }>();
  private selectionKey = "";
  constructor(
    private doc: Project,
    private built: Built,
    shots: readonly Shot[],
  ) {
    this.events = compileEvents(shots, doc);
    built.group.traverse((o) => {
      if (o instanceof Mesh) {
        const base = Array.isArray(o.material) ? o.material : [o.material],
          working = base.map((m) => m.clone());
        this.materials.set(o, {
          base,
          working,
          array: Array.isArray(o.material),
        });
        o.material = Array.isArray(o.material) ? working : working[0];
      }
      if (o instanceof Light)
        this.lights.set(o, { visible: o.visible, intensity: o.intensity });
    });
  }
  apply(time: number) {
    const selections = { ...this.doc.selections };
    this.behaviors.clear();
    this.progress.clear();
    for (const [light, base] of this.lights) {
      light.visible = base.visible;
      light.intensity = base.intensity;
    }
    for (const { event, time: at } of this.events) {
      if (at > time) break;
      if (event.kind === "variant") selections[event.optionId] = event.valueId;
      if (event.kind === "light")
        for (const [light, base] of this.lights)
          if (light.userData.atelierLight === event.lightId) {
            light.visible = event.enabled;
            light.intensity = base.intensity * (event.intensity ?? 1);
          }
    }
    for (const node of this.doc.nodes)
      if (node.behavior) {
        const value = sampleBehaviorEvents(
          this.events,
          time,
          node.id,
          node.behavior.active,
          node.behavior.duration,
        );
        this.behaviors.set(node.id, value.active);
        if (node.behavior.kind === "spin")
          this.progress.set(
            node.id,
            sampleSpinEvents(
              this.events,
              time,
              node.id,
              node.behavior.active,
              node.behavior.amount,
            ),
          );
        if (
          !node.behavior.loop &&
          ["hinge", "slide"].includes(node.behavior.kind)
        )
          this.progress.set(node.id, value.progress);
      }
    const key = JSON.stringify(selections),
      changed =
        key !== JSON.stringify(this.doc.selections) ||
        this.events.some((e) => e.time <= time && e.event.kind === "light");
    if (key + changed !== this.selectionKey) {
      this.selectionKey = key + changed;
      for (const m of this.materials.values())
        m.working.forEach((material, i) => {
          material.copy(m.base[i]);
          if (changed && material instanceof MeshStandardMaterial)
            material.lightMap = null;
          material.needsUpdate = true;
        });
      for (const node of this.doc.nodes) {
        const o = this.built.map.get(node.id);
        if (o) o.visible = node.visible;
      }
      for (const option of this.doc.options) {
        const value = option.values.find(
            (v) => v.id === (selections[option.id] ?? option.initial),
          ),
          target = this.built.map.get(option.nodeId);
        if (!value || !target) continue;
        if (option.kind === "visibility")
          target.visible = value.visible ?? true;
        else if (option.kind === "model") {
          for (const id of value.hideNodes ?? []) {
            const o = this.built.map.get(id);
            if (o) o.visible = false;
          }
          for (const id of value.showNodes ?? []) {
            const o = this.built.map.get(id);
            if (o) o.visible = true;
          }
        } else if (target instanceof Mesh)
          applyMaterial(target, option.slot, value);
      }
      this.built.group.traverse((o) => {
        o.userData.atelierPhysicalVisible = o.visible;
      });
    }
    applyBehaviors(this.built.group, time, this.behaviors, this.progress);
  }
  dispose() {
    for (const [mesh, m] of this.materials) {
      mesh.material = m.array ? m.base : m.base[0];
      m.working.forEach((v) => v.dispose());
    }
    this.materials.clear();
  }
}
