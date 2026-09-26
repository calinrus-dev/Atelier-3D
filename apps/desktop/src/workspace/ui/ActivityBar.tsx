import { t as uiText } from "../../../../../packages/i18n";
import type { NavigationState } from "../useNavigationState";
import type { WorkspaceLayout } from "../useWorkspaceLayout";

type Input = Pick<NavigationState, "shortcuts"> &
  Pick<WorkspaceLayout, "hierarchyOpen" | "setHierarchyOpen" | "setDialog">;

export function ActivityBar(props: Input) {
  const { shortcuts, hierarchyOpen, setHierarchyOpen, setDialog } = props;
  return (
    <nav className="activity-bar" aria-label={uiText("Paneles")}>
      <button
        title={uiText("Árbol · {0}", [shortcuts.hierarchy])}
        aria-label={uiText("Mostrar u ocultar el árbol")}
        aria-pressed={hierarchyOpen}
        onClick={() => setHierarchyOpen((v) => !v)}
      >
        ▤
      </button>
      <button
        title={uiText("Catálogo")}
        aria-label={uiText("Abrir catálogo")}
        onClick={() => setDialog("catalog")}
      >
        ▦
      </button>
      <button
        title={uiText("Buscar acciones · {0}", [shortcuts.palette])}
        aria-label={uiText("Buscar acciones")}
        onClick={() => setDialog("palette")}
      >
        ⌕
      </button>
      <button
        title={uiText("Exportaciones")}
        aria-label={uiText("Ver exportaciones")}
        onClick={() => setDialog("outputs")}
      >
        ↗
      </button>
    </nav>
  );
}
