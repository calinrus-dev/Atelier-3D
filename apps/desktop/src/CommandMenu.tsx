import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export function closeCommandMenus() {
  document
    .querySelectorAll<HTMLElement>(".command-popover:popover-open")
    .forEach((el) => el.hidePopover());
}

/** Native auto popovers provide one open menu, Escape, outside click and focus return. */
export function CommandMenu({
  label,
  title,
  children,
  className = "",
  closeOnAction = false,
  disabled = false,
}: {
  label: ReactNode;
  title: string;
  children: ReactNode;
  className?: string;
  closeOnAction?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const position = () => {
    const el = menu.current,
      anchor = trigger.current?.getBoundingClientRect();
    if (!el || !anchor) return;
    const width = Math.min(360, innerWidth - 24);
    el.style.width = `${width}px`;
    el.style.left = `${Math.max(12, Math.min(anchor.left, innerWidth - width - 12))}px`;
    const above = innerHeight - anchor.bottom < 240 && anchor.top > 280;
    const top = above
      ? Math.max(12, anchor.top - 330)
      : Math.min(anchor.bottom + 6, innerHeight - 100);
    el.style.top = `${top}px`;
    el.style.maxHeight = `${Math.max(80, (above ? anchor.top - 6 : innerHeight - 12) - top)}px`;
  };
  useEffect(() => {
    if (!open) return;
    const dismiss = () => menu.current?.hidePopover();
    window.addEventListener("resize", dismiss);
    return () => window.removeEventListener("resize", dismiss);
  }, [open]);
  return (
    <>
      <button
        ref={trigger}
        data-menu-trigger
        popoverTarget={id}
        aria-label={title}
        aria-expanded={open}
        disabled={disabled}
        className={className}
        title={title}
      >
        {label}
      </button>
      <div
        id={id}
        ref={menu}
        popover="auto"
        className="command-popover"
        role="dialog"
        aria-label={title}
        onBeforeToggle={(e) => {
          if (e.newState === "open") {
            closeCommandMenus();
            position();
          }
        }}
        onToggle={(e) => setOpen(e.newState === "open")}
        onClick={(e) => {
          if (
            closeOnAction &&
            (e.target as HTMLElement).closest("button:not([data-menu-trigger])")
          )
            menu.current?.hidePopover();
        }}
      >
        {children}
      </div>
    </>
  );
}

export function RibbonGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="ribbon-group" role="group" aria-label={title}>
      <div className="ribbon-actions">{children}</div>
      <span className="ribbon-label">{title}</span>
    </div>
  );
}
