import { t as uiText } from "../../../packages/i18n";
import * as Dialog from "@radix-ui/react-dialog";
import { useRef } from "react";
export function DialogBox({
  title,
  description,
  open,
  onClose,
  children,
  footer,
}: {
  title: string;
  description: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog">
          <div className="dialog-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Description>{description}</Dialog.Description>
          </div>
          <div className="dialog-body">{children}</div>
          {footer && (
            <footer className="dialog-footer">
              <button onClick={onClose}>{uiText("Cancelar")}</button>
              {footer}
            </footer>
          )}
          <Dialog.Close className="dialog-close" aria-label={uiText("Cerrar")}>
            ×
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function PanelResize({
  value,
  onChange,
  side,
}: {
  value: number;
  onChange: (value: number) => void;
  side: "left" | "right";
}) {
  const start = useRef({ x: 0, value });
  const min = side === "left" ? 150 : 220;
  const max = side === "left" ? 320 : 360;
  const update = (n: number) => onChange(Math.max(min, Math.min(max, n)));
  return (
    <div
      className="panel-resize"
      role="separator"
      aria-orientation="vertical"
      aria-label={
        side === "left"
          ? uiText("Ancho de jerarquía")
          : uiText("Ancho del inspector")
      }
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, value };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          update(
            start.current.value +
              (e.clientX - start.current.x) * (side === "left" ? 1 : -1),
          );
      }}
      onPointerUp={(e) => e.currentTarget.releasePointerCapture(e.pointerId)}
      onDoubleClick={() => update(side === "left" ? 190 : 240)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          e.stopPropagation();
          update(value + (e.key === "ArrowLeft" ? -8 : 8));
        }
      }}
    />
  );
}
