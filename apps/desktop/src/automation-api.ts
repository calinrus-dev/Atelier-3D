import { t as uiText } from "../../../packages/i18n";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { useEditor } from "./store";
import {
  applyEditorTransaction,
  transactionSchema,
} from "../../../packages/scene-core/automation";
import type { BuiltScene } from "../../../packages/viewer-runtime/Viewport";
import { sha256 } from "../../../packages/scene-core";
const revision = (value: unknown) =>
  sha256(new TextEncoder().encode(JSON.stringify(value)).buffer);
/** Development-only contract. Production bundles do not expose this object. */
export function useAutomationAPI(built: BuiltScene | null) {
  const current = useRef(built);
  current.current = built;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let executing = false;
    const snapshot = async () => {
      const state = useEditor.getState(),
        doc = state.document;
      return {
        version: 1,
        revision: await revision(doc),
        project: doc
          ? {
              id: doc.id,
              name: doc.name,
              nodes: structuredClone(doc.nodes),
              views: structuredClone(doc.views ?? []),
            }
          : null,
        selection: [...state.selection],
        diagnostic: {
          loaded: !!current.current,
          nodeCount: doc?.nodes.length ?? 0,
          undoDepth: state.past.length,
          redoDepth: state.future.length,
          dirty: doc !== state.saved,
        },
      };
    };
    const api = Object.freeze({
      version: 1,
      schema: () => z.toJSONSchema(transactionSchema),
      snapshot,
      select: (ids: unknown) => {
        const selected = z
            .array(z.string().min(1).max(180))
            .max(1000)
            .parse(ids),
          doc = useEditor.getState().document;
        if (!doc || selected.some((id) => !doc.nodes.some((n) => n.id === id)))
          throw Error(uiText("Selección inválida"));
        useEditor.getState().selectMany(selected);
      },
      execute: async (input: unknown, expectedRevision: string) => {
        if (executing) throw Error(uiText("Hay una transacción en curso"));
        executing = true;
        try {
          const state = useEditor.getState(),
            doc = state.document;
          if (!doc || !current.current)
            throw Error(uiText("Espera a que se cargue la escena"));
          if (expectedRevision !== (await revision(doc)))
            throw Error(uiText("Revisión desactualizada"));
          if (useEditor.getState().document !== doc)
            throw Error(uiText("La escena ha cambiado"));
          const result = applyEditorTransaction(
            doc,
            input,
            current.current.map,
          );
          state.commit((d) => Object.assign(d, result.document));
          return {
            version: 1,
            revision: await revision(useEditor.getState().document),
            changed: result.changed,
          };
        } finally {
          executing = false;
        }
      },
      undo: () => {
        if (executing) throw Error(uiText("Hay una transacción en curso"));
        useEditor.getState().undo();
      },
      redo: () => {
        if (executing) throw Error(uiText("Hay una transacción en curso"));
        useEditor.getState().redo();
      },
    });
    const target = window as unknown as { atelierAutomation?: typeof api };
    target.atelierAutomation = api;
    return () => {
      if (target.atelierAutomation === api) delete target.atelierAutomation;
    };
  }, []);
}
