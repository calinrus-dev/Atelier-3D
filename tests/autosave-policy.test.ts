import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newProject, type CameraState } from "../packages/document";

const spies = vi.hoisted(() => ({
  contexts: 0,
  closeRequested: undefined as
    ((event: { preventDefault: () => void }) => Promise<void>) | undefined,
  saveProject: vi.fn(),
  saveThumbnail: vi.fn(),
  invoke: vi.fn(),
}));

// The hooks run once, as on mount: state lives in the store and in the refs.
vi.mock("react", async (load) => ({
  ...(await load<typeof import("react")>()),
  useEffect: (effect: () => void) => void effect(),
  useCallback: (callback: unknown) => callback,
  useRef: (current: unknown) => ({ current }),
}));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    onCloseRequested: async (listener: typeof spies.closeRequested) => {
      spies.closeRequested = listener;
      return () => {};
    },
  }),
}));
vi.mock("../apps/desktop/src/backend", () => ({
  native: true,
  invoke: spies.invoke,
  recent: async () => [],
  listLibrary: async () => [],
  saveProject: spies.saveProject,
  saveThumbnail: spies.saveThumbnail,
  base64: () => "",
  readProject: vi.fn(),
  readAsset: vi.fn(),
}));
vi.mock("../packages/scene-core", async (load) => ({
  ...(await load<typeof import("../packages/scene-core")>()),
  buildScene: async () => ({ group: {}, dispose: () => {} }),
}));
vi.mock("../packages/viewer-runtime/render", () => ({
  ImageRenderer: class {
    constructor() {
      spies.contexts++;
    }
    warm = async () => {};
    png = async () => new Uint8Array();
    dispose = () => {};
  },
}));
vi.mock("../packages/ui/sound", () => ({ playSound: vi.fn() }));

const { AutosaveScheduler, contentChanged, decideAutosave } =
  await import("../apps/desktop/src/autosave-policy");
const { useEditor } = await import("../apps/desktop/src/store");
const { SaveQueue } = await import("../apps/desktop/src/save-queue");
const { useProjectCommands } =
  await import("../apps/desktop/src/workspace/useProjectCommands");
const { useAutosave } =
  await import("../apps/desktop/src/workspace/useAutosave");
const { TopBar } = await import("../apps/desktop/src/workspace/ui/TopBar");
const { defaultBindings } =
  await import("../packages/viewer-runtime/shortcuts");

const PERIOD = 45_000;

function mountEditor(cameraDirty = false) {
  useEditor.getState().open(newProject());
  const opened = useEditor.getState().document!;
  const cameraRef = { current: opened.camera as CameraState | undefined };
  const setBusy = vi.fn();
  const setError = vi.fn();
  const setNotice = vi.fn();
  const session = {
    cameraRef,
    saveQueue: { current: new SaveQueue() },
    setCameraDirty: vi.fn(),
    setRecents: vi.fn(),
    setLibrary: vi.fn(),
    setError,
    setNotice,
    state: useEditor.getState(),
    doc: opened,
  };
  const commands = useProjectCommands(
    session as unknown as Parameters<typeof useProjectCommands>[0],
  );
  useAutosave({
    ...commands,
    setError,
    busy: "",
    // Same contract as useFeedback.run.
    run: async (label: string, task: () => Promise<void>) => {
      setBusy(label);
      try {
        await task();
      } catch (error) {
        setError(String(error));
      } finally {
        setBusy("");
      }
    },
    videoActive: false,
    interacting: false,
    cameraDirty,
  } as unknown as Parameters<typeof useAutosave>[0]);
  return { ...commands, opened, cameraRef, setBusy, setError, setNotice };
}
const rename = (name: string) =>
  useEditor.getState().commit((d) => {
    d.name = name;
  });
const moved = (camera: CameraState): CameraState => ({
  ...camera,
  position: [9, 9, 9],
});
/** Leaves the next write in flight until the returned function settles it. */
function holdNextWrite(write = spies.saveProject) {
  let settle = (_error?: Error) => {};
  write.mockImplementationOnce(
    () =>
      new Promise<void>((done, fail) => {
        settle = (error) => (error ? fail(error) : done());
      }),
  );
  return async (error?: Error) => {
    settle(error);
    await vi.advanceTimersByTimeAsync(0);
  };
}
/** Clicks the real home button, with `dirty` as useEditorSession derives it. */
function goHome(save: () => Promise<void>) {
  const state = useEditor.getState();
  const bar = TopBar({
    state,
    doc: state.document,
    dirty: state.document !== state.saved,
    save,
    run: (_: string, task: () => Promise<void>) => task(),
    refresh: async () => {},
    setCameraDirty: vi.fn(),
    setPage: vi.fn(),
    shortcuts: defaultBindings,
  } as unknown as Parameters<typeof TopBar>[0])!;
  bar.props.children[0].props.onClick();
}
const lastWritten = () => spies.saveProject.mock.lastCall![0];
const input = (type: string, fields: object) =>
  window.dispatchEvent(Object.assign(new Event(type), fields));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("sessionStorage", { getItem: () => null });
  spies.contexts = 0;
  for (const spy of [spies.saveProject, spies.saveThumbnail, spies.invoke])
    spy.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("autosave policy", () => {
  const ready = { dirty: true, inputActive: false, blocked: false };

  it("saves when dirty, skips when clean and defers while input is held", () => {
    expect(decideAutosave(ready)).toBe("save");
    expect(decideAutosave({ ...ready, dirty: false })).toBe("skip");
    expect(decideAutosave({ ...ready, blocked: true })).toBe("defer");
    // A walk may not have published its camera yet, so it must not be skipped.
    expect(
      decideAutosave({ dirty: false, inputActive: true, blocked: false }),
    ).toBe("defer");
  });

  it("asks for a thumbnail on content changes, not on camera changes", () => {
    const saved = newProject();
    const camera = moved(saved.camera);
    expect(contentChanged(saved, { ...saved, camera, modified: "now" })).toBe(
      false,
    );
    expect(contentChanged(saved, { ...saved, nodes: [] })).toBe(true);
    expect(contentChanged(saved, { ...saved, views: [] })).toBe(true);
    expect(contentChanged(null, saved)).toBe(true);
  });

  it("coalesces requests made during a save into a single follow-up", async () => {
    const finish: (() => void)[] = [];
    const save = vi.fn(() => new Promise<void>((done) => finish.push(done)));
    const scheduler = new AutosaveScheduler({
      conditions: () => ready,
      save,
      onSaved: vi.fn(),
      onError: vi.fn(),
    });
    const first = scheduler.request();
    void scheduler.request();
    void scheduler.request();
    expect(save).toHaveBeenCalledTimes(1);
    finish[0]();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    finish[1]();
    await first;
    expect(save).toHaveBeenCalledTimes(2);
  });
});

describe("autosave wiring", () => {
  it("saves an edited document without setting busy", async () => {
    const { setBusy } = mountEditor();
    rename("Edited");
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(spies.saveProject).toHaveBeenCalledTimes(1);
    expect(spies.contexts).toBe(1);
    expect(setBusy).not.toHaveBeenCalled();
  });

  it("saves a camera-only change without a WebGL context", async () => {
    const { opened, cameraRef } = mountEditor(true);
    cameraRef.current = moved(opened.camera);
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(spies.saveProject.mock.calls[0][0].camera.position).toEqual([
      9, 9, 9,
    ]);
    expect(spies.contexts).toBe(0);
  });

  it("leaves the open document in place so the camera is not reset", async () => {
    const { cameraRef, opened } = mountEditor();
    rename("Edited");
    cameraRef.current = moved(opened.camera);
    const edited = useEditor.getState().document;
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(useEditor.getState().document).toBe(edited);
    expect(useEditor.getState().saved).toBe(edited);
  });

  it.each([
    ["walk key", "keydown", "keyup", { code: "KeyW" }],
    ["pointer drag", "pointerdown", "pointerup", { pointerId: 1 }],
  ])("defers during a %s and saves once idle", async (_, down, up, fields) => {
    mountEditor();
    rename("Edited");
    input(down, fields);
    await vi.advanceTimersByTimeAsync(PERIOD * 2);
    expect(spies.saveProject).not.toHaveBeenCalled();
    input(up, fields);
    await vi.advanceTimersByTimeAsync(1000);
    expect(spies.saveProject).toHaveBeenCalledTimes(1);
  });

  it("releases a held key on blur and saves after the idle time", async () => {
    mountEditor();
    rename("Edited");
    input("keydown", { code: "KeyW" });
    await vi.advanceTimersByTimeAsync(PERIOD);
    input("blur", {});
    await vi.advanceTimersByTimeAsync(399);
    expect(spies.saveProject).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(spies.saveProject).toHaveBeenCalledTimes(1);
  });

  it("saves again after an undo during the write", async () => {
    const { opened } = mountEditor();
    const finishWrite = holdNextWrite();
    rename("Edited");
    await vi.advanceTimersByTimeAsync(PERIOD);
    useEditor.getState().undo();
    await finishWrite();
    expect(lastWritten().name).toBe("Edited");
    expect(useEditor.getState().document).toBe(opened);
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(spies.saveProject).toHaveBeenCalledTimes(2);
    expect(lastWritten().name).toBe(opened.name);
  });

  it.each([
    ["project", spies.saveProject],
    ["thumbnail", spies.saveThumbnail],
  ])(
    "saves an undo before going home during the %s write",
    async (_, write) => {
      const { opened, save } = mountEditor();
      const finishWrite = holdNextWrite(write);
      rename("Edited");
      await vi.advanceTimersByTimeAsync(PERIOD);
      useEditor.getState().undo();
      goHome(save);
      await finishWrite();
      expect(useEditor.getState().document).toBeNull();
      expect(lastWritten().name).toBe(opened.name);
    },
  );

  it("saves an undo once, a period after the write fails", async () => {
    const { opened } = mountEditor();
    const finishWrite = holdNextWrite();
    rename("Edited");
    await vi.advanceTimersByTimeAsync(PERIOD);
    useEditor.getState().undo();
    await finishWrite(Error("disk full"));
    await vi.advanceTimersByTimeAsync(PERIOD - 1);
    expect(spies.saveProject).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(PERIOD * 2);
    expect(spies.saveProject).toHaveBeenCalledTimes(2);
    expect(lastWritten().name).toBe(opened.name);
  });

  it("keeps an edit made during a manual save", async () => {
    const { save } = mountEditor();
    const finishWrite = holdNextWrite();
    rename("First");
    const saving = save();
    await vi.advanceTimersByTimeAsync(0);
    rename("Second");
    await finishWrite();
    await saving;
    const { document, saved } = useEditor.getState();
    expect(document!.name).toBe("Second");
    expect(saved!.name).toBe("First");
  });

  it("saves an edit made during the write on the next period", async () => {
    mountEditor();
    const finishWrite = holdNextWrite();
    rename("First");
    await vi.advanceTimersByTimeAsync(PERIOD);
    rename("Second");
    await finishWrite();
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(spies.saveProject).toHaveBeenCalledTimes(2);
    expect(lastWritten().name).toBe("Second");
  });

  it("leaves a project opened during queued writes untouched and clean", async () => {
    const { opened, save } = mountEditor();
    const finishWrite = holdNextWrite();
    rename("Edited");
    await vi.advanceTimersByTimeAsync(PERIOD);
    void save();
    useEditor.getState().open(newProject());
    const next = useEditor.getState().document;
    await finishWrite();
    expect(lastWritten().id).toBe(opened.id);
    expect(useEditor.getState().document).toBe(next);
    expect(useEditor.getState().saved).toBe(next);
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(spies.saveProject).toHaveBeenCalledTimes(2);
  });

  it("writes the latest edit and camera when closed during a write", async () => {
    const { opened, cameraRef } = mountEditor();
    const finishWrite = holdNextWrite();
    rename("First");
    await vi.advanceTimersByTimeAsync(PERIOD);
    rename("Second");
    cameraRef.current = moved(opened.camera);
    const closing = spies.closeRequested!({ preventDefault: () => {} });
    await vi.advanceTimersByTimeAsync(0);
    expect(spies.invoke).not.toHaveBeenCalled();
    await finishWrite();
    await closing;
    expect(lastWritten().name).toBe("Second");
    expect(lastWritten().camera.position).toEqual([9, 9, 9]);
    expect(spies.invoke).toHaveBeenCalledWith("close_app");
  });

  it("reports a failed write and retries on the next period", async () => {
    const { setError } = mountEditor();
    rename("Edited");
    spies.saveProject.mockRejectedValueOnce(Error("disk full"));
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(setError).toHaveBeenCalledWith(expect.stringContaining("disk full"));
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(spies.saveProject).toHaveBeenCalledTimes(2);
    expect(useEditor.getState().saved).toBe(useEditor.getState().document);
  });

  it("warns about a failed thumbnail and retries it after a camera move", async () => {
    const { setNotice } = mountEditor(true);
    rename("Edited");
    spies.saveThumbnail.mockRejectedValueOnce(Error("no thumbnail"));
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(setNotice).toHaveBeenLastCalledWith(
      expect.stringContaining("miniatura"),
    );
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(spies.contexts).toBe(2);
    await vi.advanceTimersByTimeAsync(PERIOD);
    expect(spies.contexts).toBe(2);
  });

  it("saves before closing the window, even during input", async () => {
    mountEditor();
    input("keydown", { code: "KeyW" });
    await spies.closeRequested!({ preventDefault: () => {} });
    expect(spies.saveProject).toHaveBeenCalledTimes(1);
    expect(spies.invoke).toHaveBeenCalledWith("close_app");
  });

  it("keeps the window open when the closing save fails", async () => {
    const { setError } = mountEditor();
    spies.saveProject.mockRejectedValueOnce(Error("disk full"));
    await spies.closeRequested!({ preventDefault: () => {} });
    expect(setError).toHaveBeenCalledWith(expect.stringContaining("disk full"));
    expect(spies.invoke).not.toHaveBeenCalled();
  });
});
