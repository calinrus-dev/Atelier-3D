import { useEditor } from "../../store";
import type { Selection } from "../useSelection";
import type { Transforms } from "../useTransforms";
import type { EditorSession } from "../useEditorSession";
import type { ObjectCommands } from "../useObjectCommands";
import type { Catalogs } from "../useCatalogs";
import type { WorkspaceLayout } from "../useWorkspaceLayout";

type Input = Pick<Selection, "selected"> &
  Pick<Transforms, "dims" | "physicalScale" | "updateNode"> &
  Pick<EditorSession, "state"> &
  Pick<ObjectCommands, "duplicate" | "removeSelection"> &
  Pick<Catalogs, "setLibName"> &
  Pick<WorkspaceLayout, "setDialog">;

export function ObjectSummary(props: Input) {
  const {
    selected,
    dims,
    physicalScale,
    updateNode,
    state,
    duplicate,
    removeSelection,
    setLibName,
    setDialog,
  } = props;
  if (!selected) return null;
  return (
    <section className="inspector-object-summary">
      <h3>{selected.name}</h3>
      <div
        className="dimension-summary"
        aria-label="Dimensiones de la selección"
      >
        {["Ancho", "Alto", "Fondo"].map((label, axis) => (
          <span key={label}>
            <small>{label}</small>
            <strong>
              {(
                dims.getComponent(axis) *
                Math.abs(physicalScale.getComponent(axis))
              ).toFixed(2)}{" "}
              m
            </strong>
          </span>
        ))}
      </div>
      <div
        className="inspector-tools"
        aria-label="Herramientas de la selección"
      >
        {(["translate", "rotate", "scale"] as const).map((mode, i) => (
          <button
            key={mode}
            aria-pressed={state.tool === mode}
            onClick={() => useEditor.setState({ tool: mode })}
          >
            {["Mover", "Girar", "Tamaño"][i]}
          </button>
        ))}
      </div>
      <p className="field-help">
        {state.tool === "translate"
          ? "Arrastra la pieza sobre su apoyo. La flecha vertical cambia su altura."
          : state.tool === "rotate"
            ? "Gira con el aro horizontal. Mayús permite ajustar con precisión."
            : "Selecciona una herramienta o introduce una medida exacta."}
      </p>
      <label>
        Nombre
        <input
          value={selected.name}
          onChange={(e) =>
            updateNode(selected.id, (n) => {
              n.name = e.target.value || "Objeto";
            })
          }
        />
      </label>
      <div className="row">
        <button onClick={duplicate}>Duplicar</button>
        <button onClick={removeSelection}>Quitar</button>
        <button
          onClick={() => {
            setLibName(selected.name);
            setDialog("library");
          }}
        >
          Guardar recurso
        </button>
      </div>
      <details className="inspector-disclosure">
        <summary>Visibilidad y bloqueo</summary>
        <label className="check">
          <input
            type="checkbox"
            checked={selected.visible}
            onChange={(e) =>
              updateNode(selected.id, (n) => {
                n.visible = e.target.checked;
              })
            }
          />
          Visible en escena
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={selected.published}
            onChange={(e) =>
              updateNode(selected.id, (n) => {
                n.published = e.target.checked;
              })
            }
          />
          Incluir en publicación
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={selected.locked}
            onChange={(e) =>
              updateNode(selected.id, (n) => {
                n.locked = e.target.checked;
              })
            }
          />
          Bloquear transformación
        </label>
      </details>
    </section>
  );
}
