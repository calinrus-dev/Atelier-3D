import { t as uiText } from "../../../../../packages/i18n";
import { DialogBox } from "../../EditorChrome";
import { PlanImportPanel } from "../../PlanImportPanel";
import { Box3 } from "three";
import type { WorkspaceLayout } from "../useWorkspaceLayout";
import type { EditorSession } from "../useEditorSession";
import type { Feedback } from "../useFeedback";

type Input = Pick<WorkspaceLayout, "dialog" | "setDialog"> &
  Pick<EditorSession, "doc" | "built" | "state"> &
  Pick<Feedback, "setNotice">;

export function PlanImportDialog(props: Input) {
  const { dialog, setDialog, doc, built, state, setNotice } = props;
  return (
    <DialogBox
      title={uiText("Crear espacios desde un plano")}
      description={uiText(
        "Calibra una imagen con una medida conocida y marca las zonas interiores.",
      )}
      open={dialog === "plan-import"}
      onClose={() => setDialog(null)}
    >
      <PlanImportPanel
        onCreate={(nodes, resources) => {
          if (!doc) return;
          const roots = nodes.filter((n) => !n.parentId);
          if (built && doc.nodes.length) {
            const existing = new Box3().setFromObject(built.group);
            const left = Math.min(
              ...roots.map(
                (n) => n.matrix[12] - (n.roomConfig?.width ?? 0) / 2,
              ),
            );
            if (!existing.isEmpty())
              for (const n of roots) n.matrix[12] += existing.max.x + 1 - left;
          }
          state.commit((d) => {
            d.nodes.push(...nodes);
            Object.assign(d.resources, resources);
          });
          state.select(roots[0]?.id ?? null);
          setDialog(null);
          setNotice(
            uiText(
              "Espacios creados junto al contenido existente. Puedes moverlos y conectarlos desde el inspector.",
            ),
          );
        }}
      />
    </DialogBox>
  );
}
