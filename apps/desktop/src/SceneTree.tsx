import type { SceneNode, Project } from "../../../packages/document";
import { NodeIcon } from "../../../packages/ui/Icons";
import { CommandMenu } from "./CommandMenu";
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
}) {
  const rooms = new Set(p.rooms.map((r) => r.id));
  const childrenOf = (parent: string | null) =>
    p.doc.nodes.filter((n) => n.parentId === parent && !p.hidden.has(n.id));
  const tree = (parent: string | null, depth = 0): React.ReactNode =>
    childrenOf(parent).map((n) => {
      const children = childrenOf(n.id),
        isRoom = rooms.has(n.id),
        open = p.expanded[n.id] ?? ((isRoom || depth === 0) && !n.catalogId);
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
                aria-label={`${open ? "Ocultar" : "Mostrar"} contenido de ${n.name}`}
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
                aria-label={`Renombrar ${n.name}`}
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
                {!n.visible && <small>oculto</small>}
                {n.locked && <small>🔒</small>}
              </button>
            )}
            {isRoom && (
              <CommandMenu
                label="+"
                title={`Añadir a ${n.name}`}
                className="tree-add"
                closeOnAction
                disabled={p.disabled}
              >
                <strong>{n.name}</strong>
                <button onClick={() => p.add(n.id, "catalog")}>
                  Mueble del catálogo…
                </button>
                <button onClick={() => p.add(n.id, "library")}>
                  Recurso de biblioteca
                </button>
                <button onClick={() => p.add(n.id, "import")}>
                  Importar modelo…
                </button>
              </CommandMenu>
            )}
            <CommandMenu
              label="⋯"
              title={`Opciones de ${n.name}`}
              className="tree-more"
              closeOnAction
              disabled={p.disabled}
            >
              <button onClick={() => p.toggle(n.id, "visible")}>
                {n.visible ? "Ocultar" : "Mostrar"}
              </button>
              <button onClick={() => p.toggle(n.id, "locked")}>
                {n.locked ? "Desbloquear" : "Bloquear"}
              </button>
              <button onClick={() => p.rename({ id: n.id, value: n.name })}>
                Renombrar
              </button>
            </CommandMenu>
          </div>
          {children.length > 0 && open && tree(n.id, depth + 1)}
        </div>
      );
    });
  return <>{tree(null)}</>;
}
