import { t as uiText } from "../../../packages/i18n";
import type { SceneNode, Project } from "../../../packages/document";
import { NodeIcon } from "../../../packages/ui/Icons";
import { CommandMenu } from "./CommandMenu";
import { useEffect, useMemo, useRef } from "react";
import { filterTree } from "../../../packages/document/tree-filter";
type Rename = { id: string; value: string } | null;
export function SceneTree(p: {
  doc: Project;
  rooms: SceneNode[];
  hidden: Set<string>;
  selection: string[];
  expanded: Record<string, boolean>;
  expand: (id: string, open: boolean) => void;
  renaming: Rename;
  rename: (r: Rename) => void;
  finishRename: () => void;
  select: (id: string, additive: boolean) => void;
  context: (id: string, x: number, y: number) => void;
  add: (id: string, kind: "catalog" | "library" | "import") => void;
  toggle: (id: string, key: "visible" | "locked") => void;
  move: (id: string, room: string) => void;
  disabled: boolean;
  query?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const index = useMemo(
    () => filterTree(p.doc.nodes, p.query ?? "", p.selection, p.hidden),
    [p.doc.nodes, p.query, p.selection, p.hidden],
  );
  const selectionKey = p.selection.join("|");
  useEffect(() => {
    host.current
      ?.querySelector(".tree-node.selected")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selectionKey]);
  const rooms = new Set(p.rooms.map((r) => r.id));
  const childrenOf = (parent: string | null) =>
    index.children.get(parent) ?? [];
  const tree = (parent: string | null, depth = 0): React.ReactNode =>
    childrenOf(parent).map((n) => {
      const children = childrenOf(n.id),
        isRoom = rooms.has(n.id),
        open =
          index.parents.has(n.id) ||
          (p.expanded[n.id] ?? ((isRoom || depth === 0) && !n.catalogId));
      if (
        !parent &&
        !isRoom &&
        children.length === 1 &&
        rooms.has(children[0].id)
      )
        return <div key={n.id}>{tree(n.id, depth)}</div>;
      return (
        <div key={n.id}>
          <div
            className="tree-row"
            role="treeitem"
            aria-level={depth + 1}
            aria-selected={p.selection.includes(n.id)}
            aria-expanded={children.length ? open : undefined}
            style={{ paddingLeft: 6 + depth * 9 }}
            onDragOver={(e) => {
              if (
                isRoom &&
                !p.disabled &&
                e.dataTransfer.types.includes("application/x-atelier-node")
              ) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (isRoom && !p.disabled) {
                const id = e.dataTransfer.getData("application/x-atelier-node");
                if (id) p.move(id, n.id);
              }
            }}
          >
            {children.length ? (
              <button
                className="tree-toggle"
                aria-label={uiText("{0} contenido de {1}", [
                  open ? "Ocultar" : "Mostrar",
                  n.name,
                ])}
                aria-expanded={open}
                onClick={() => p.expand(n.id, !open)}
              >
                <span
                  style={{ display: "block", rotate: open ? "90deg" : "0deg" }}
                >
                  ›
                </span>
              </button>
            ) : (
              <span className="tree-leaf" />
            )}
            {p.renaming?.id === n.id ? (
              <input
                className="tree-rename"
                aria-label={uiText("Renombrar {0}", [n.name])}
                autoFocus
                value={p.renaming.value}
                onFocus={(e) => e.target.select()}
                onChange={(e) => p.rename({ id: n.id, value: e.target.value })}
                onBlur={p.finishRename}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") p.finishRename();
                  if (e.key === "Escape") p.rename(null);
                }}
              />
            ) : (
              <button
                className={`tree-node ${p.selection.includes(n.id) ? "selected" : ""}`}
                draggable={
                  !isRoom && !n.surfaceRole && !n.locked && !p.disabled
                }
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-atelier-node", n.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                aria-pressed={p.selection.includes(n.id)}
                onClick={(e) =>
                  p.select(n.id, e.ctrlKey || e.metaKey || e.shiftKey)
                }
                onDoubleClick={() =>
                  !p.disabled && p.rename({ id: n.id, value: n.name })
                }
                title={n.name}
                onContextMenu={(e) => {
                  e.preventDefault();
                  p.context(n.id, e.clientX, e.clientY);
                }}
              >
                <span className="node-icon">
                  <NodeIcon
                    kind={
                      isRoom
                        ? "room"
                        : n.catalogId || rooms.has(n.parentId ?? "")
                          ? "furniture"
                          : children.length
                            ? "group"
                            : "mesh"
                    }
                  />
                </span>
                <span>{n.name}</span>
                {!n.visible && <small>{uiText("oculto")}</small>}
                {n.locked && <small>🔒</small>}
              </button>
            )}
            {isRoom && (
              <CommandMenu
                label="+"
                title={uiText("Añadir a {0}", [n.name])}
                className="tree-add"
                closeOnAction
                disabled={p.disabled}
              >
                <strong>{n.name}</strong>
                <button onClick={() => p.add(n.id, "catalog")}>
                  {uiText("Mueble del catálogo…")}
                </button>
                <button onClick={() => p.add(n.id, "library")}>
                  {uiText("Recurso de biblioteca")}
                </button>
                <button onClick={() => p.add(n.id, "import")}>
                  {uiText("Importar modelo…")}
                </button>
              </CommandMenu>
            )}
            <CommandMenu
              label="⋯"
              title={uiText("Opciones de {0}", [n.name])}
              className="tree-more"
              closeOnAction
              disabled={p.disabled}
            >
              <button onClick={() => p.toggle(n.id, "visible")}>
                {n.visible ? uiText("Ocultar") : uiText("Mostrar")}
              </button>
              <button onClick={() => p.toggle(n.id, "locked")}>
                {n.locked ? uiText("Desbloquear") : uiText("Bloquear")}
              </button>
              <button onClick={() => p.rename({ id: n.id, value: n.name })}>
                {uiText("Renombrar")}
              </button>
            </CommandMenu>
          </div>
          {children.length > 0 && open && tree(n.id, depth + 1)}
        </div>
      );
    });
  return (
    <div ref={host}>
      {index.filtered && (
        <p className="tree-search-result" role="status">
          {index.matches}{" "}
          {uiText("coincidencias · la selección permanece visible")}
        </p>
      )}
      {tree(null)}
    </div>
  );
}
