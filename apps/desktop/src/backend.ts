import { t as uiText } from "../../../packages/i18n";
import {
  invoke as tauriInvoke,
  isTauri,
  type InvokeArgs,
  type InvokeOptions,
} from "@tauri-apps/api/core";
import { nativeMessage } from "../../../packages/i18n";
export async function invoke<T>(
  command: string,
  args?: InvokeArgs,
  options?: InvokeOptions,
): Promise<T> {
  // A package holds the same document as the project file.
  if (command === "portable_save" || command === "resource_pack_save") {
    const { document } = args as { document: Project };
    args = { document: encodeProject(document) };
  }
  try {
    return await tauriInvoke<T>(command, args, options);
  } catch (error) {
    throw Error(
      nativeMessage(error instanceof Error ? error.message : String(error)),
    );
  }
}
import {
  validateProject,
  type LibraryAsset,
  type Project,
} from "../../../packages/document";
import { encodeProject } from "../../../packages/document/scenarios";
import { sha256 } from "../../../packages/scene-core";
export const native = isTauri();
export function base64(bytes: ArrayBuffer | Uint8Array) {
  const a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < a.length; i += 32768)
    binary += String.fromCharCode(...a.subarray(i, i + 32768));
  return btoa(binary);
}
export function unbase64(data: string) {
  return Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
}
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("atelier-dev", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("assets");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function storeAsset(buffer: ArrayBuffer): Promise<string> {
  if (native) return invoke("store_asset", { data: base64(buffer) });
  const h = await sha256(buffer);
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction("assets", "readwrite");
    t.objectStore("assets").put(buffer, h);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
  db.close();
  return h;
}
export async function readAsset(hash: string): Promise<ArrayBuffer> {
  if (native) {
    const result = await invoke<ArrayBuffer | number[]>("read_asset", { hash });
    return result instanceof ArrayBuffer
      ? result
      : new Uint8Array(result).buffer;
  }
  const db = await database();
  return new Promise((resolve, reject) => {
    const r = db
      .transaction("assets", "readonly")
      .objectStore("assets")
      .get(hash);
    r.onsuccess = () => {
      db.close();
      if (r.result) resolve(r.result);
      else reject(Error(uiText("Recurso local ausente")));
    };
    r.onerror = () => reject(r.error);
  });
}
export interface Recent {
  id: string;
  name: string;
  modified: string;
  thumbnail: string;
}
export async function recent(): Promise<Recent[]> {
  if (native) return invoke("recent_projects");
  return JSON.parse(localStorage.getItem("atelier-recents") ?? "[]");
}
export async function saveProject(project: Project, thumbnail?: string) {
  const document = encodeProject(project);
  if (native)
    return invoke("save_project", {
      document,
      thumbnail: thumbnail?.split(",")[1] ?? null,
    });
  localStorage.setItem(
    `atelier-project-${document.id}`,
    JSON.stringify(document),
  );
  const list = (await recent()).filter((p) => p.id !== document.id);
  list.unshift({
    id: document.id,
    name: document.name,
    modified: document.modified,
    thumbnail: thumbnail ?? "",
  });
  localStorage.setItem("atelier-recents", JSON.stringify(list));
}
export async function readProject(id: string) {
  return validateProject(
    native
      ? await invoke("read_project", { id })
      : JSON.parse(localStorage.getItem(`atelier-project-${id}`) ?? "null"),
  );
}
export async function deleteProject(id: string) {
  if (native) return invoke("project_delete", { id });
  const saved = localStorage.getItem(`atelier-project-${id}`);
  if (saved) localStorage.setItem(`atelier-deleted-${id}-${Date.now()}`, saved);
  localStorage.removeItem(`atelier-project-${id}`);
  localStorage.setItem(
    "atelier-recents",
    JSON.stringify((await recent()).filter((p) => p.id !== id)),
  );
}
export async function saveThumbnail(id: string, thumbnail: string) {
  if (native)
    return invoke("save_thumbnail", { id, data: thumbnail.split(",")[1] });
  const list = await recent();
  const project = list.find((p) => p.id === id);
  if (project) {
    project.thumbnail = thumbnail;
    localStorage.setItem("atelier-recents", JSON.stringify(list));
  }
}
export async function listLibrary(): Promise<LibraryAsset[]> {
  return native
    ? invoke("library_list")
    : JSON.parse(localStorage.getItem("atelier-library") ?? "[]");
}
export async function saveLibrary(asset: LibraryAsset) {
  if (native) return invoke("library_save", { asset });
  const all = (await listLibrary()).filter((a) => a.id !== asset.id);
  all.push(asset);
  localStorage.setItem("atelier-library", JSON.stringify(all));
}
export async function saveOutput(
  kind: "png" | "glb" | "pdf" | "docx" | "csv",
  bytes: ArrayBuffer | Uint8Array,
): Promise<{ id: string; path: string }> {
  if (native) return invoke("save_output", { kind, data: base64(bytes) });
  const url = URL.createObjectURL(new Blob([bytes as BlobPart]));
  const a = document.createElement("a");
  a.href = url;
  a.download = `atelier.${kind}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return {
    id: `browser-${crypto.randomUUID()}`,
    path: "Descargado mediante el navegador",
  };
}
