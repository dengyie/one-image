// Source: awesome-ui llms.txt #39
import React, { useEffect, useRef, useState } from "react";
import { UiIcon } from "./UiIcon";
import { useEscapeHandler } from "../../application/escape-stack";
import { usePresence } from "../../application/use-presence";
import { useDialogFocus } from "../../application/use-dialog-focus";

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  /** Visual + semantic weight of the action. */
  tone?: "danger" | "warning" | "default";
  /** When set, the user must type this exact text before confirming. */
  requireText?: string;
  loading?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
  className?: string;
}

const TONE_META = {
  danger: {
    chip: "bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400",
    button:
      "bg-rose-600 hover:bg-rose-500 text-white focus-visible:ring-rose-500",
    icon: "alert-triangle" as const,
  },
  warning: {
    chip: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400",
    button:
      "bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold focus-visible:ring-amber-500",
    icon: "alert-triangle" as const,
  },
  default: {
    chip: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400",
    button:
      "bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 focus-visible:ring-emerald-500",
    icon: "info" as const,
  },
};

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  confirmText = "确认",
  cancelText = "取消",
  tone = "default",
  requireText,
  loading = false,
  onConfirm,
  onCancel,
  className = "",
}) => {
  const [typed, setTyped] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);

  const { mounted, exiting } = usePresence(isOpen, 140);

  // Reset the type-to-confirm input every time the dialog opens.
  useEffect(() => {
    if (isOpen) setTyped("");
  }, [isOpen]);

  useEscapeHandler(isOpen && !loading, () => onCancel?.());
  useDialogFocus(isOpen, panelRef);

  if (!mounted) return null;

  const meta = TONE_META[tone] || TONE_META.default;
  const blocked = Boolean(requireText) && typed !== requireText;
  const canConfirm = !blocked && !loading;

  return (
    <div
      data-confirm-dialog="true"
      className={`${exiting ? "oi-fade-out" : "oi-fade-in"} fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => isOpen && !loading && onCancel?.()}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`${exiting ? "oi-zoom-out" : "oi-zoom-in"} w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-5 shadow-2xl ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${meta.chip}`}>
            <UiIcon name={meta.icon} size={18} />
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
            {description && (
              <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{description}</p>
            )}
          </div>
        </div>

        {requireText && (
          <div className="mt-4">
            <label className="mb-1.5 block text-[11px] text-zinc-500 dark:text-zinc-400">
              请输入 <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-200">{requireText}</span> 以确认
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireText}
              autoFocus
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-800 dark:text-zinc-200 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onCancel?.()}
            disabled={loading}
            className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={() => canConfirm && onConfirm?.()}
            disabled={!canConfirm}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 ${meta.button}`}
          >
            {loading && <UiIcon name="loader" size={12} className="animate-spin" />}
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
