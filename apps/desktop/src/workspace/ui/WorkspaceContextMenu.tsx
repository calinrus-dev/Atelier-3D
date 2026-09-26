import { t as uiText } from "../../../../../packages/i18n";
import { shortcutLabel } from "../../../../../packages/viewer-runtime/shortcuts";
import { fitCamera } from "../../../../../packages/viewer-runtime/render";
import { makeShot } from "../../../../../packages/document/film";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { Selection } from "../useSelection";
import type { EditorSession } from "../useEditorSession";
import type { RoomDraft } from "../useRoomDraft";
import type { NavigationState } from "../useNavigationState";
import type { PlacementDraft } from "../usePlacementDraft";
import type { ObjectCommands } from "../useObjectCommands";
import type { Catalogs } from "../useCatalogs";

type Input = Pick<
  WorkspaceLayout,
  "contextMenu" | "setContextMenu" | "setDialog"
> &
  Pick<
    Selection,
    | "selected"
    | "multiple"
    | "selectionObject"
    | "hiddenArchitecture"
    | "selectionLocked"
    | "selectedRoots"
  > &
  Pick<EditorSession, "state" | "setCamera"> &
  Pick<RoomDraft, "setRenaming"> &
  Pick<NavigationState, "shortcuts" | "compare" | "setIsolated" | "isolated"> &
  Pick<PlacementDraft, "setReplaceId"> &
  Pick<ObjectCommands, "duplicate" | "removeSelection"> &
  Pick<Catalogs, "setLibName">;

export function WorkspaceContextMenu(props: Input) {
  const {
    contextMenu,
    setContextMenu,
    setDialog,
    selected,
    multiple,
    selectionObject,
    hiddenArchitecture,
    selectionLocked,
    selectedRoots,
    state,
    setCamera,
    setRenaming,
    shortcuts,
    compare,
    setIsolated,
    isolated,
    setReplaceId,
    duplicate,
    removeSelection,
    setLibName,
  } = props;
  return (
    <>
      {contextMenu && selected && (
        <div
          className="context-dismiss"
          onPointerDown={() => setContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setContextMenu(null);
          }}
        >
          <div
            className="context-menu"
            role="menu"
            aria-label={uiText("Acciones de {0}", [selected.name])}
            style={{
              left: Math.max(
                8,
                Math.min(contextMenu.x, window.innerWidth - 235),
              ),
              top: Math.max(
                8,
                Math.min(contextMenu.y, window.innerHeight - 490),
              ),
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              const buttons = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:not(:disabled)",
                ),
              );
              const index = buttons.indexOf(
                document.activeElement as HTMLButtonElement,
              );
              if (e.key === "Escape") {
                e.preventDefault();
                setContextMenu(null);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                buttons[
                  (index + (e.key === "ArrowDown" ? 1 : buttons.length - 1)) %
                    buttons.length
                ]?.focus();
              }
            }}
          >
            <strong>
              {multiple
                ? uiText("{0} piezas", [state.selection.length])
                : selected.name}
            </strong>
            {!multiple && (
              <button
                role="menuitem"
                onClick={() => {
                  setRenaming({ id: selected.id, value: selected.name });
                  setContextMenu(null);
                }}
              >
                {uiText("Renombrar")}{" "}
                <kbd>{shortcutLabel(shortcuts.rename)}</kbd>
              </button>
            )}
            <button
              role="menuitem"
              onClick={() => {
                if (selectionObject) setCamera(fitCamera(selectionObject));
                setContextMenu(null);
              }}
            >
              {uiText("Centrar pieza")}{" "}
              <kbd>{shortcutLabel(shortcuts.frame)}</kbd>
            </button>
            {!multiple &&
              !selected.roomConfig &&
              !hiddenArchitecture.has(selected.id) && (
                <button
                  role="menuitem"
                  disabled={!!compare || selectionLocked}
                  onClick={() => {
                    setReplaceId(selected.id);
                    setContextMenu(null);
                    setDialog("catalog-manager");
                  }}
                >
                  {uiText("Sustituir desde catálogo…")}
                </button>
              )}
            <button
              role="menuitem"
              onClick={() => {
                setIsolated(isolated ? null : state.selection);
                setContextMenu(null);
              }}
            >
              {isolated ? uiText("Volver a escena") : uiText("Aislar pieza")}
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setDialog("comparison");
                setContextMenu(null);
              }}
            >
              {uiText("Comparar con otra pieza…")}
            </button>
            <button
              role="menuitem"
              onClick={() => {
                state.commit((d) => {
                  d.film ??= { shots: [] };
                  if (d.film.shots.length < 60)
                    d.film.shots.push(
                      makeShot(selected.id, "orbit-left", selected.name),
                    );
                });
                setContextMenu(null);
                setDialog("film");
              }}
            >
              {uiText("Crear plano de vídeo")}
            </button>
            {!multiple && selected.parentId && (
              <button
                role="menuitem"
                onClick={() => {
                  state.select(selected.parentId);
                  setContextMenu(null);
                }}
              >
                {uiText("Seleccionar grupo padre")}
              </button>
            )}
            <button
              role="menuitem"
              disabled={!!compare}
              onClick={() => {
                duplicate();
                setContextMenu(null);
              }}
            >
              {uiText("Duplicar")}
            </button>
            <button
              role="menuitem"
              disabled={!!compare}
              onClick={() => {
                state.commit((d) => {
                  for (const n of d.nodes)
                    if (selectedRoots.some((r) => r.id === n.id))
                      n.visible = !selected.visible;
                });
                setContextMenu(null);
              }}
            >
              {selected.visible
                ? uiText("Ocultar pieza")
                : uiText("Mostrar pieza")}
            </button>
            <button
              role="menuitem"
              disabled={!!compare}
              onClick={() => {
                setLibName(multiple ? "Conjunto de piezas" : selected.name);
                setDialog("library");
                setContextMenu(null);
              }}
            >
              {uiText("Guardar en biblioteca…")}
            </button>
            <button
              role="menuitem"
              disabled={!!compare}
              className="danger-action"
              onClick={() => {
                removeSelection();
                setContextMenu(null);
              }}
            >
              {uiText("Quitar de la escena")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
