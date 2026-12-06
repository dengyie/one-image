// Source: awesome-ui llms.txt #71
import React, { useRef } from "react";
import { UiIcon } from "./UiIcon";
import { useEscapeHandler } from "../../application/escape-stack";
import { usePresence } from "../../application/use-presence";
import { useDialogFocus } from "../../application/use-dialog-focus";

export interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg" | "xl";
  /** Close on backdrop click / Escape. Defaults to true. */
  dismissible?: boolean;
  /** Close button in the header. Defaults to true. */
  showClose?: boolean;
  /** Footer actions; rendered right-aligned. */
  footer?: React.ReactNode;
  onClose?: () => void;
  children?: React.ReactNode;
  className?: string;
  panelClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<ModalProps["size"]>, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-2xl",
};

export const Modal: React.FC<ModalProps> = ({
  open,
  title,
  description,
  size = "md",
  dismissible = true,
  showClose = true,
  footer,
  onClose,
  children,
  className = "",
  panelClassName = "",
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const { mounted, exiting } = usePresence(open, 140);

  useEscapeHandler(open && dismissible, () => onClose?.());
  useDialogFocus(open, panelRef);

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 select-text ${className}`}
      onMouseDown={(event) => {
        if (dismissible && open && panelRef.current && !panelRef.current.contains(event.target as Node)) onClose?.();
      }}
    >
      <div
        aria-hidden="true"
        className={`${exiting ? "oi-fade-out" : "oi-fade-in"} absolute inset-0 bg-zinc-950/60 backdrop-blur-sm`}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`${exiting ? "oi-zoom-out" : "oi-zoom-in"} relative flex max-h-[88vh] w-full ${SIZE_CLASSES[size]} flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 ${panelClassName}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">{title}</h2>
            {description && (
              <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{description}</p>
            )}
          </div>
          {showClose && (
            <button
              type="button"
              aria-label="关闭"
              onClick={onClose}
              className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
            >
              <UiIcon name="x" size={16} />
            </button>
          )}
        </div>
        {children && <div className="flex-1 overflow-y-auto px-5 py-4 text-xs text-zinc-600 dark:text-zinc-300">{children}</div>}
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-zinc-100 bg-zinc-50 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-950/50">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default Modal;
