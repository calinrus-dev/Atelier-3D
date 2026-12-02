export interface BudgetEvidence {
  revision: string;
  proposals: {
    label: string;
    currency: string;
    total: number;
    unpriced: number;
  }[];
  difference?: number | null;
}

export interface ChatEntry {
  budgetOnly?: boolean;
  notebookOnly?: boolean;
  budgetEvidence?: BudgetEvidence;
  outcome?: "applied" | "declined" | "executed";
  role: "user" | "assistant" | "event";
  text: string;
}

export interface Chat {
  id: string;
  projectId: string;
  title: string;
  updated: number;
  entries: ChatEntry[];
}

export function newChat(projectId: string): Chat {
  return {
    id: crypto.randomUUID(),
    projectId,
    title: "",
    updated: Date.now(),
    entries: [],
  };
}

let database: Promise<IDBDatabase> | undefined;
function openHistory() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("atelier-agent-chats", 1);
    request.onupgradeneeded = () => {
      request.result
        .createObjectStore("chats", { keyPath: "id" })
        .createIndex("project", "projectId");
    };
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      database = undefined;
      reject(Error("IndexedDB: blocked"));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      db.onclose = () => {
        database = undefined;
      };
      resolve(db);
    };
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
  });
  return database;
}

export async function listChats(projectId: string): Promise<Chat[]> {
  const db = await openHistory();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction("chats")
      .objectStore("chats")
      .index("project")
      .getAll(projectId);
    request.onsuccess = () =>
      resolve((request.result as Chat[]).sort((a, b) => b.updated - a.updated));
    request.onerror = () => reject(request.error);
  });
}

export async function appendChatEntry(
  chat: Chat,
  entry: ChatEntry,
): Promise<void> {
  const db = await openHistory();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("chats", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
    const store = tx.objectStore("chats");
    // Read and append in the same transaction so simultaneous windows retain both messages.
    const existing = store.get(chat.id);
    existing.onsuccess = () => {
      const current = existing.result as Chat | undefined;
      const title =
        current?.title ||
        chat.title ||
        (entry.role === "user" ? entry.text.slice(0, 72) : "");
      store.put({
        id: chat.id,
        projectId: chat.projectId,
        title,
        updated: Math.max(current?.updated ?? 0, chat.updated),
        entries: [...(current?.entries ?? []), entry],
      });
    };
  });
}
