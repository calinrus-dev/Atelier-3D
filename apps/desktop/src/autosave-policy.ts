import type { Project } from "../../../packages/document";

export const AUTOSAVE_PERIOD_MS = 45_000;
/** Quiet time after input, long enough for controls to publish their camera. */
export const INPUT_IDLE_MS = 400;

export interface AutosaveConditions {
  /** The document or its camera differs from the last save. */
  dirty: boolean;
  /** A key, pointer or transform gesture is held. */
  inputActive: boolean;
  /** Another command or a video export owns the project. */
  blocked: boolean;
}

/**
 * Input goes first: walking publishes its camera, and so `dirty`, every 100 ms
 * while rendering and on release, so a held key can precede the change.
 */
export function decideAutosave(c: AutosaveConditions) {
  if (c.blocked || c.inputActive) return "defer";
  return c.dirty ? "save" : "skip";
}

/**
 * Whether a document needs a new thumbnail. Edits share unchanged branches, so
 * identity per field is enough and large projects are never serialized.
 */
export function contentChanged(saved: Project | null, current: Project) {
  if (!saved) return true;
  const keys = new Set([...Object.keys(saved), ...Object.keys(current)]);
  keys.delete("camera");
  keys.delete("modified");
  return [...keys].some(
    (key) => Reflect.get(saved, key) !== Reflect.get(current, key),
  );
}

/** Keeps at most one autosave running and one owed, however many are requested. */
export class AutosaveScheduler {
  private due = false;
  private running = false;
  constructor(
    private readonly host: {
      conditions: () => AutosaveConditions;
      save: () => Promise<void>;
      onSaved: () => void;
      onError: (error: unknown) => void;
    },
  ) {}
  /** The period elapsed: an autosave is owed. */
  request() {
    this.due = true;
    return this.resume();
  }
  /** Conditions changed: run the owed autosave if it can start now. */
  async resume() {
    while (this.due && !this.running) {
      const decision = decideAutosave(this.host.conditions());
      if (decision === "defer") return;
      this.due = false;
      if (decision === "skip") return;
      this.running = true;
      try {
        await this.host.save();
        this.host.onSaved();
      } catch (error) {
        this.host.onError(error);
      } finally {
        this.running = false;
      }
    }
  }
}
