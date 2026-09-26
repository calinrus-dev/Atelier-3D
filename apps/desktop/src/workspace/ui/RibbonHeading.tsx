import { CommandMenu } from "../../CommandMenu";
import { defaultLighting } from "../../../../../packages/document";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { Scenarios } from "../useScenarios";
import type { Selection } from "../useSelection";
import type { NavigationState } from "../useNavigationState";

type Input = Pick<WorkspaceLayout, "toolTab" | "setToolTab" | "setDialog"> &
  Pick<EditorSession, "doc" | "state"> &
  Pick<Scenarios, "compareDoc" | "snapshot"> &
  Pick<Selection, "selected"> &
  Pick<NavigationState, "isolated" | "setIsolated" | "compare" | "setCompare">;

export function RibbonHeading(props: Input) {
  const {
    toolTab,
    setToolTab,
    setDialog,
    doc,
    state,
    compareDoc,
    snapshot,
    selected,
    isolated,
    setIsolated,
    compare,
    setCompare,
  } = props;
  if (!doc) return null;
  return (
    <div className="ribbon-heading">
      <div
        className="command-tabs"
        role="tablist"
        aria-label="Herramientas del estudio"
      >
        {(["edit", "room", "view", "video"] as const).map((tab, i) => (
          <button
            key={tab}
            role="tab"
            id={`tab-${tab}`}
            aria-controls="ribbon-tools"
            tabIndex={toolTab === tab ? 0 : -1}
            aria-selected={toolTab === tab}
            onClick={() => setToolTab(tab)}
            onKeyDown={(e) => {
              const tabs = ["edit", "room", "view", "video"] as const;
              const next =
                e.key === "ArrowRight"
                  ? (i + 1) % 4
                  : e.key === "ArrowLeft"
                    ? (i + 3) % 4
                    : e.key === "Home"
                      ? 0
                      : e.key === "End"
                        ? 3
                        : -1;
              if (next >= 0) {
                e.preventDefault();
                setToolTab(tabs[next]);
                document.getElementById(`tab-${tabs[next]}`)?.focus();
              }
            }}
          >
            {["Edición", "Estancia", "Vistas", "Vídeo"][i]}
          </button>
        ))}
      </div>
      <div className="ribbon-menus" aria-label="Ajustes de escena">
        <CommandMenu label="Ambiente" title="Ambiente">
          <div className="environment-settings">
            <h3>Luz y fondo</h3>
            <p>Se guardan con el proyecto y se usan al presentar y exportar.</p>
            <label>
              Iluminación de estudio
              <select
                aria-label="Iluminación de estudio"
                value={(doc.lighting ?? defaultLighting).exposure}
                onChange={(e) =>
                  state.commit((d) => {
                    d.lighting = {
                      ...(d.lighting ?? defaultLighting),
                      exposure: Number(e.target.value),
                    };
                  })
                }
              >
                <option value={0.75}>Suave</option>
                <option value={0.9}>Equilibrada</option>
                <option value={1.1}>Luminosa</option>
              </select>
            </label>
            <fieldset>
              <legend>Fondo del estudio</legend>
              <div className="backdrop-swatches">
                {[
                  { name: "Automático", color: "auto" },
                  { name: "Salvia", color: "#aeb3ab" },
                  { name: "Arena", color: "#bbb1a2" },
                  { name: "Piedra", color: "#989c9e" },
                  { name: "Grafito", color: "#343c3b" },
                ].map((b) => (
                  <button
                    key={b.name}
                    aria-label={`Fondo ${b.name}`}
                    aria-pressed={
                      (doc.lighting ?? defaultLighting).background === b.color
                    }
                    onClick={() =>
                      state.commit((d) => {
                        d.lighting = {
                          ...(d.lighting ?? defaultLighting),
                          background: b.color,
                        };
                      })
                    }
                  >
                    <span
                      style={{
                        background:
                          b.color === "auto"
                            ? "linear-gradient(135deg,#d9ded9 50%,#626f69 50%)"
                            : b.color,
                      }}
                    />
                    {b.name}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </CommandMenu>
        <CommandMenu
          label={compareDoc ? compareDoc.label : "Propuestas"}
          title="Propuestas"
        >
          <div className="proposal-settings">
            <button onClick={() => setDialog("scenarios")}>
              Comparar y gestionar escenarios…
            </button>
            <button
              disabled={!selected && !isolated}
              aria-pressed={!!isolated}
              onClick={() => setIsolated(isolated ? null : state.selection)}
            >
              {isolated ? "Volver a escena" : "Aislar"}
            </button>
            <button
              onClick={snapshot}
              disabled={!doc.nodes.length || doc.snapshots.length >= 12}
            >
              Guardar propuesta
            </button>
            {doc.snapshots.map((s) => (
              <button
                key={s.id}
                aria-pressed={compare === s.id}
                onClick={() => setCompare(compare === s.id ? null : s.id)}
              >
                {s.label}
              </button>
            ))}
            {compare && (
              <button onClick={() => setCompare(null)}>Actual</button>
            )}
          </div>
        </CommandMenu>
      </div>
    </div>
  );
}
