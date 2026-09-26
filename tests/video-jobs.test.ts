import { beforeEach, expect, it, vi } from "vitest";
import { newProject } from "../packages/document";
const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  dispose: vi.fn(),
  imageDispose: vi.fn(),
  png: vi.fn(),
}));
vi.mock("../apps/desktop/src/backend", () => ({ invoke: mocks.invoke }));
vi.mock("../packages/scene-core", () => ({
  buildScene: async () => ({
    group: {},
    map: new Map(),
    dispose: mocks.dispose,
  }),
}));
vi.mock("../packages/viewer-runtime/render", () => ({
  orbitCamera: (camera: unknown) => camera,
  ImageRenderer: class {
    async warm() {}
    png = mocks.png;
    dispose = mocks.imageDispose;
  },
}));
import { renderVideo } from "../apps/desktop/src/video-export";
import type { AssetCache } from "../packages/scene-core";
const spec = {
  width: 64,
  height: 64,
  fps: 24,
  frames: 3,
  mp4: false,
  quality: "draft",
  soundtrack: false,
  volume: 0.3,
};
function options() {
  const doc = newProject();
  doc.lighting = { background: "auto", exposure: 1, cutaway: false };
  return {
    spec,
    snapshot: {
      document: doc,
      source: "orbit" as const,
      orbitDegrees: 90,
      transparent: false,
    },
    cache: {} as AssetCache,
    canceled: () => false,
    onJob: vi.fn(),
    onProgress: vi.fn(),
    onPhase: vi.fn(),
    onStart: vi.fn(),
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.png.mockResolvedValue(new Uint8Array([1, 2]));
  mocks.invoke.mockImplementation(async (name: string) =>
    name === "video_start"
      ? "job-1"
      : name === "video_finish"
        ? { id: "out-1", path: "export" }
        : undefined,
  );
});
it("pausing keeps written frames and releases renderer resources", async () => {
  let stop = false;
  const opts = options();
  await expect(
    renderVideo({
      ...opts,
      canceled: () => stop,
      discarded: () => false,
      onProgress: (n) => {
        if (n === 1) stop = true;
      },
    }),
  ).rejects.toThrow("cancelada");
  expect(
    mocks.invoke.mock.calls.filter((c) => c[0] === "video_frame"),
  ).toHaveLength(1);
  expect(mocks.invoke).toHaveBeenCalledWith("video_suspend", { id: "job-1" });
  expect(mocks.invoke.mock.calls.some((c) => c[0] === "video_cancel")).toBe(
    false,
  );
  expect(mocks.dispose).toHaveBeenCalledOnce();
  expect(mocks.imageDispose).toHaveBeenCalledOnce();
});
it("explicit cancel discards only its job, while rendering failure preserves the job", async () => {
  let stop = false;
  await expect(
    renderVideo({
      ...options(),
      canceled: () => stop,
      onProgress: (n) => {
        if (n === 1) stop = true;
      },
    }),
  ).rejects.toThrow();
  expect(mocks.invoke).toHaveBeenCalledWith("video_cancel", { id: "job-1" });
  vi.clearAllMocks();
  mocks.png.mockRejectedValueOnce(Error("GPU unavailable"));
  await expect(renderVideo(options())).rejects.toThrow("GPU unavailable");
  expect(mocks.invoke).toHaveBeenCalledWith("video_suspend", { id: "job-1" });
});
it("resume uses the saved project and only renders missing frames", async () => {
  const saved = options();
  saved.snapshot.document.name = "Proyecto de origen";
  mocks.invoke.mockImplementation(async (name: string) =>
    name === "video_resume"
      ? { id: "old-job", spec, snapshot: saved.snapshot, next: 2 }
      : name === "video_finish"
        ? { id: "out-1", path: "export" }
        : undefined,
  );
  const opts = options();
  opts.snapshot.document.name = "Otro proyecto abierto";
  await renderVideo({ ...opts, resumeId: "old-job" });
  expect(mocks.png).toHaveBeenCalledOnce();
  expect(mocks.invoke).toHaveBeenCalledWith(
    "video_frame",
    expect.any(Uint8Array),
    { headers: { "x-job-id": "old-job", "x-frame-index": "2" } },
  );
  expect(mocks.invoke).toHaveBeenCalledWith(
    "output_record",
    expect.objectContaining({
      item: expect.objectContaining({ projectId: saved.snapshot.document.id }),
    }),
  );
  expect(
    mocks.invoke.mock.calls.some(
      (c) =>
        c[0] === "video_start" ||
        c[0] === "video_cancel" ||
        c[0] === "video_suspend",
    ),
  ).toBe(false);
});
