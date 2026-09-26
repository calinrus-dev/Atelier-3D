import type { NavigationState } from "../useNavigationState";
import type { WorkspaceLayout } from "../useWorkspaceLayout";

type Input = Pick<NavigationState, "shortcuts"> &
  Pick<WorkspaceLayout, "hierarchyOpen" | "setHierarchyOpen" | "setDialog">;

export function ActivityBar(props: Input) {
  const { shortcuts, hierarchyOpen, setHierarchyOpen, setDialog } = props;
  return (
    <nav className="activity-bar" aria-label="Paneles">
      <button
        title={`Árbol · ${shortcuts.hierarchy}`}
        aria-label="Mostrar u ocultar el árbol"
        aria-pressed={hierarchyOpen}
        onClick={() => setHierarchyOpen((v) => !v)}
      >
        ▤
      </button>
      <button
        title="Catálogo"
        aria-label="Abrir catálogo"
        onClick={() => setDialog("catalog")}
      >
        ▦
      </button>
      <button
        title={`Buscar acciones · ${shortcuts.palette}`}
        aria-label="Buscar acciones"
        onClick={() => setDialog("palette")}
      >
        ⌕
      </button>
      <button
        title="Exportaciones"
        aria-label="Ver exportaciones"
        onClick={() => setDialog("outputs")}
      >
        ↗
      </button>
    </nav>
  );
}
