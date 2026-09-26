import { create } from "zustand";
import { type Project, validateProject } from "../../../packages/document";
import { boundedHistory } from "./history";
import { editDocument } from "./document-edit";
import { freeze } from "immer";
interface EditorState {
  document: Project | null;
  saved: Project | null;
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

function retainedSelection(document: Project, selectedIds: string[]) {
  const valid = new Set(document.nodes.map((node) => node.id));
  const selection = selectedIds.filter((id) => valid.has(id));
  return { selection, selected: selection.at(-1) ?? null };
}

export const useEditor = create<EditorState>((set, get) => ({
  document: null,
  saved: null,
  past: [],
  future: [],
  selected: null,
  selection: [],
  tool: "select",
  open: (doc) => {
    const document = freeze(validateProject(doc), true);
    set({
      document,
      past: [],
      future: [],
      saved: document,
      selected: null,
      selection: [],
    });
  },
  commit: (edit) => {
    const current = get().document;
    if (!current) return;
    const next = editDocument(current, edit);
    if (next === current) return;
    set({
      document: next,
      past: boundedHistory([...get().past, current]),
      future: [],
      ...retainedSelection(next, get().selection),
    });
  },
  undo: () => {
    const s = get();
    if (!s.past.length || !s.document) return;
    const document = s.past.at(-1)!;
    set({
      document,
      past: s.past.slice(0, -1),
      future: [s.document, ...s.future],
      ...retainedSelection(document, s.selection),
    });
  },
  redo: () => {
    const s = get();
    if (!s.future.length || !s.document) return;
    const document = s.future[0];
    set({
      document,
      past: boundedHistory([...s.past, s.document]),
      future: s.future.slice(1),
      ...retainedSelection(document, s.selection),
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
  markSaved: (doc) => set({ saved: freeze(doc, true) }),
}));
