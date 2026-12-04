// Source: awesome-ui llms.txt #263
import React, { useEffect } from "react";
import { UiIcon, type UiIconName } from "./UiIcon";

export interface ActionSheetAction {
  id: string;
  label: string;
  /** Optional UiIcon name rendered on the trailing edge. */
  icon?: UiIconName;
  /** Secondary caption under the label. */
  hint?: string;
  /** `danger` renders the destructive coral/red treatment. */
  tone?: "default" | "danger";
  disabled?: boolean;
}

export interface ActionSheetFooterAction {
  id: string;
  label: string;
  icon?: UiIconName;
  variant?: "primary" | "secondary";
}

export interface ActionSheetProps {
  open: boolean;
  /** Small gray metadata line above the actions, e.g. "5 October 2026, 9:09 AM". */
  meta?: string;
  title?: string;
  description?: string;
  actions?: ActionSheetAction[];
  /** Dual capsule actions docked at the bottom of the sheet. */
  footer?: ActionSheetFooterAction[];
  cancelText?: string;
  onAction?: (id: string) => void;
  onCancel?: () => void;
  className?: string;
}

export const ActionSheet: React.FC<ActionSheetProps> = ({
  open,
  meta,
  title,
  description,
  actions = [],
  footer = [],
  cancelText = "取消",
  onAction,
  onCancel,
  className = "",
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel?.();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      data-action-sheet
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm ${className}`}
      role="dialog"
      aria-modal="true"
      aria-label={title || "操作选项"}
      onClick={() => onCancel?.()}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
        onClick={(event) => event.stopPropagation()}
      >
        <span
          data-sheet-handle
          aria-hidden="true"
          className="mx-auto mt-2 block h-1 w-9 rounded-full bg-zinc-300 dark:bg-zinc-600"
        />

        {(meta || title || description) && (
          <div className="border-b border-zinc-100 px-4 pb-3 pt-2 dark:border-zinc-800">
            {meta && (
              <p data-sheet-meta className="text-[11px] text-zinc-400 dark:text-zinc-500">
                {meta}
              </p>
            )}
            {title && (
              <h2 className="mt-0.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
            )}
            {description && (
              <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{description}</p>
            )}
          </div>
        )}

        {actions.length > 0 && (
          <div data-sheet-actions>
            {actions.map((action, index) => {
              const danger = action.tone === "danger";
              return (
                <button
                  key={action.id}
                  type="button"
                  data-action-sheet-action={action.id}
                  data-sheet-tone={danger ? "danger" : "default"}
                  disabled={action.disabled}
                  onClick={() => !action.disabled && onAction?.(action.id)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[13px] transition-colors first:pt-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                    index > 0 ? "border-t border-zinc-100 dark:border-zinc-800" : ""
                  } ${
                    danger
                      ? "text-rose-500 hover:bg-rose-50/70 dark:text-rose-400 dark:hover:bg-rose-950/30"
                      : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/60"
                  } ${action.disabled ? "cursor-not-allowed opacity-40" : ""}`}
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{action.label}</span>
                    {action.hint && (
                      <span className="mt-0.5 block text-[11px] font-normal text-zinc-400 dark:text-zinc-500">
                        {action.hint}
                      </span>
                    )}
                  </span>
                  {action.icon && (
                    <UiIcon
                      name={action.icon}
                      size={17}
                      className={danger ? "text-rose-500 dark:text-rose-400" : "text-zinc-400 dark:text-zinc-500"}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {footer.length > 0 && (
          <div
            data-sheet-footer
            className="flex items-center gap-2 border-t border-zinc-100 px-4 py-3 dark:border-zinc-800"
          >
            {footer.map((item) => {
              const primary = item.variant === "primary";
              return (
                <button
                  key={item.id}
                  type="button"
                  data-action-sheet-footer-action={item.id}
                  onClick={() => onAction?.(item.id)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 ${
                    primary
                      ? "bg-indigo-600 text-white hover:bg-indigo-500 focus-visible:ring-indigo-500"
                      : "border border-zinc-200 text-zinc-700 hover:bg-zinc-50 focus-visible:ring-indigo-500 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  }`}
                >
                  {item.icon && <UiIcon name={item.icon} size={14} />}
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="border-t border-zinc-100 p-2 dark:border-zinc-800">
          <button
            type="button"
            data-action-sheet-cancel
            onClick={() => onCancel?.()}
            className="w-full rounded-xl px-4 py-2.5 text-[13px] font-semibold text-zinc-500 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
          >
            {cancelText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ActionSheet;
