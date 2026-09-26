import { t as uiText } from "../../../../../packages/i18n";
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
        aria-label={uiText("Herramientas del estudio")}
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
            {
              [
                uiText("Edición"),
                uiText("Estancia"),
                uiText("Vistas"),
                uiText("Vídeo"),
              ][i]
            }
          </button>
        ))}
      </div>
      <div className="ribbon-menus" aria-label={uiText("Ajustes de escena")}>
        <CommandMenu label={uiText("Ambiente")} title={uiText("Ambiente")}>
          <div className="environment-settings">
            <h3>{uiText("Luz y fondo")}</h3>
            <p>
              {uiText(
                "Se guardan con el proyecto y se usan al presentar y exportar.",
              )}
            </p>
            <label>
              {uiText("Iluminación de estudio")}
              <select
                aria-label={uiText("Iluminación de estudio")}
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
                <option value={0.75}>{uiText("Suave")}</option>
                <option value={0.9}>{uiText("Equilibrada")}</option>
                <option value={1.1}>{uiText("Luminosa")}</option>
              </select>
            </label>
            <fieldset>
              <legend>{uiText("Fondo del estudio")}</legend>
              <div className="backdrop-swatches">
                {[
                  { name: uiText("Automático"), color: "auto" },
                  { name: uiText("Salvia"), color: "#aeb3ab" },
                  { name: uiText("Arena"), color: "#bbb1a2" },
                  { name: uiText("Piedra"), color: "#989c9e" },
                  { name: uiText("Grafito"), color: "#343c3b" },
                ].map((b) => (
                  <button
                    key={b.name}
                    aria-label={uiText("Fondo {0}", [b.name])}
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
          label={compareDoc ? compareDoc.label : uiText("Propuestas")}
          title={uiText("Propuestas")}
        >
          <div className="proposal-settings">
            <button onClick={() => setDialog("scenarios")}>
              {uiText("Comparar y gestionar escenarios…")}
            </button>
            <button
              disabled={!selected && !isolated}
              aria-pressed={!!isolated}
              onClick={() => setIsolated(isolated ? null : state.selection)}
            >
              {isolated ? uiText("Volver a escena") : uiText("Aislar")}
            </button>
            <button
              onClick={snapshot}
              disabled={!doc.nodes.length || doc.snapshots.length >= 12}
            >
              {uiText("Guardar propuesta")}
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
              <button onClick={() => setCompare(null)}>
                {uiText("Actual")}
              </button>
            )}
          </div>
        </CommandMenu>
      </div>
    </div>
  );
}
