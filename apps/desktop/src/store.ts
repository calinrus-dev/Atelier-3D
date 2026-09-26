import { create } from "zustand";
import { type Project, validateProject } from "../../../packages/document";
import { boundedHistory } from "./history";
interface EditorState {
  document: Project | null;
  saved: string;
  past: Project[];
  future: Project[];
  selected: string | null;
  selection: string[];
  tool: "select" | "translate" | "rotate" | "scale";
  open: (doc: Project) => void;
  commit: (edit: (doc: Project) => void) => void;
  undo: () => void;
  redo: () => void;
  select: (id: string | null, additive?: boolean) => void;
  selectMany: (ids: string[]) => void;
  markSaved: (doc: Project) => void;
}
export const useEditor = create<EditorState>((set, get) => ({
  document: null,
  saved: "",
  past: [],
  future: [],
  selected: null,
  selection: [],
  tool: "select",
  open: (doc) =>
    set({
      document: validateProject(doc),
      past: [],
      future: [],
      saved: JSON.stringify(doc),
      selected: null,
      selection: [],
    }),
  commit: (edit) => {
    const current = get().document;
    if (!current) return;
    const next = structuredClone(current);
    edit(next);
    if (JSON.stringify(next) === JSON.stringify(current)) return;
    next.modified = new Date().toISOString();
    validateProject(next);
    set({
      document: next,
      past: boundedHistory([...get().past, current]),
      future: [],
    });
  },
  undo: () => {
    const s = get();
    if (!s.past.length || !s.document) return;
    set({
      document: s.past.at(-1)!,
      past: s.past.slice(0, -1),
      future: [s.document, ...s.future],
      selected: null,
      selection: [],
    });
  },
  redo: () => {
    const s = get();
    if (!s.future.length || !s.document) return;
    set({
      document: s.future[0],
      past: boundedHistory([...s.past, s.document]),
      future: s.future.slice(1),
      selected: null,
      selection: [],
    });
  },
  select: (id, additive = false) => {
    if (id === null) {
      set({ selected: null, selection: [] });
      return;
    }
    if (!get().document?.nodes.some((n) => n.id === id)) return;
    const before = get().selection;
    const selection = additive
      ? before.includes(id)
        ? before.filter((v) => v !== id)
        : [...before, id]
      : [id];
    set({ selection, selected: selection.at(-1) ?? null });
  },
  selectMany: (ids) => {
    const valid = new Set(get().document?.nodes.map((n) => n.id));
    const selection = [...new Set(ids)].filter((id) => valid.has(id));
    set({ selection, selected: selection.at(-1) ?? null });
  },
  markSaved: (doc) => set({ saved: JSON.stringify(doc) }),
}));
