import { t as uiText } from "../../../../../packages/i18n";
import type { EditorSession } from "../useEditorSession";
import type { Selection } from "../useSelection";

type Input = Pick<EditorSession, "doc" | "state"> & Pick<Selection, "selected">;

export function OptionInspector(props: Input) {
  const { doc, state, selected } = props;
  if (!doc || !selected) return null;
  return (
    <section>
      <h3>{uiText("Opciones de este objeto")}</h3>
      {doc.options
        .filter((o) => o.nodeId === selected.id)
        .map((o) => (
          <div className="option-row" key={o.id}>
            <label>
              {o.label}
              <select
                value={doc.selections[o.id] ?? o.initial}
                onChange={(e) =>
                  state.commit((d) => {
                    d.selections[o.id] = e.target.value;
                  })
                }
              >
                {o.values.map((v) => (
                  <option value={v.id} key={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              title={uiText("Quitar opción")}
              onClick={() =>
                state.commit((d) => {
                  d.options = d.options.filter((x) => x.id !== o.id);
                  delete d.selections[o.id];
                })
              }
            >
              ×
            </button>
          </div>
        ))}
    </section>
  );
}
