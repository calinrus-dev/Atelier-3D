import { expect, it, vi } from "vitest";
import { newProject } from "../packages/document";
import { AssetCache, sha256 } from "../packages/scene-core";
import { createPublicationCache } from "../packages/export-core/publication-cache";
import { captureScenario } from "../packages/document/scenarios";
const mocks = vi.hoisted(() => ({ publication: vi.fn() }));
vi.mock("../packages/export-core", () => ({ publication: mocks.publication }));
vi.mock("../apps/desktop/src/backend", () => ({ readAsset: vi.fn() }));
import { usePresentation } from "../apps/desktop/src/workspace/usePresentation";
import { useEditor } from "../apps/desktop/src/store";

it("resuelve escena, HDR, audio y lightmaps por identidad y rechaza recursos ausentes", async () => {
  const buffers = [0, 1, 2, 3].map(
    (i) => new Uint8Array([103, 108, 84, 70, i]).buffer,
  );
  const hashes = await Promise.all(buffers.map(sha256));
  const cache = await createPublicationCache({
    bytes: buffers[0],
    additionalAssets: Object.fromEntries(
      hashes.slice(1).map((h, i) => [h, buffers[i + 1]]),
    ),
  });
  for (let i = 0; i < hashes.length; i++)
    expect(await cache.resolve(hashes[i])).toEqual(buffers[i]);
  await expect(cache.resolve("f".repeat(64))).rejects.toThrow(
    "Falta un recurso",
  );
  await cache.dispose();
});

it("presenta los escenarios y recursos completos sin cambiar el proyecto", async () => {
  const doc = newProject("Presentación");
  doc.snapshots.push(captureScenario(doc, "Antes"));
  doc.lighting = { background: "#123456", exposure: 1 };
  doc.snapshots.push(captureScenario(doc, "Después"));
  const original = JSON.stringify(doc);
  const hdr = new Uint8Array([1, 2, 3]).buffer;
  const hash = await sha256(hdr);
  mocks.publication.mockImplementation(async (document, _cache, settings) => ({
    bytes: new Uint8Array([4, 5, 6]).buffer,
    additionalAssets: { [hash]: hdr },
    manifest: {
      scene: {
        ...document,
        snapshots: settings?.scenarios ? document.snapshots : [],
      },
    },
  }));
  const setPresentation = vi.fn(),
    setPresentationCache = vi.fn();
  const camera = {
    ...doc.camera,
    position: [1, 2, 3] as [number, number, number],
  };
  await usePresentation({
    doc,
    state: useEditor.getState(),
    save: vi.fn(),
    publishCommercial: false,
    studioName: "",
    cameraRef: { current: camera },
    setPresentation,
    setPresentationCache,
  }).showPresentation();
  expect(setPresentation.mock.calls[0][0].scene.snapshots).toHaveLength(2);
  expect(setPresentation.mock.calls[0][0].scene.camera).toEqual(camera);
  const cache: AssetCache = setPresentationCache.mock.calls[0][0];
  expect(await cache.resolve(hash)).toEqual(hdr);
  expect(JSON.stringify(doc)).toBe(original);
  await cache.dispose();
});
