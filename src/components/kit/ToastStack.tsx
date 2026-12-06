// Source: awesome-ui llms.txt #21
import React, { useEffect, useRef, useState } from "react";
import { UiIcon, UiIconName } from "./UiIcon";

export interface ToastItem {
  id: string | number;
  message: string;
  type?: "success" | "error" | "warning" | "info";
}

export interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss?: (id: string | number) => void;
  duration?: number;
  className?: string;
}

const TYPE_META: Record<string, { icon: UiIconName; color: string; bar: string }> = {
  success: { icon: "check-circle", color: "text-emerald-500", bar: "bg-emerald-500" },
  error: { icon: "circle-x", color: "text-rose-500", bar: "bg-rose-500" },
  warning: { icon: "alert-triangle", color: "text-amber-500", bar: "bg-amber-500" },
  info: { icon: "sparkles", color: "text-sky-500", bar: "bg-sky-500" },
};

const ToastCard: React.FC<{
  toast: ToastItem;
  duration: number;
  onDismiss?: (id: string | number) => void;
}> = ({ toast, duration, onDismiss }) => {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const remainingRef = useRef<number>(duration);
  const startedAtRef = useRef<number>(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    remainingRef.current = duration;
  }, [toast.id, duration]);

  useEffect(() => {
    if (duration <= 0) return;
    if (paused) {
      if (startedAtRef.current > 0) {
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
        startedAtRef.current = 0;
      }
      return;
    }
    const left = remainingRef.current;
    if (left <= 0) {
      onDismissRef.current?.(toast.id);
      return;
    }
    startedAtRef.current = Date.now();
    const timer = setTimeout(() => {
      onDismissRef.current?.(toast.id);
    }, left);
    return () => {
      if (startedAtRef.current > 0) {
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
        startedAtRef.current = 0;
      }
      clearTimeout(timer);
    };
  }, [toast.id, duration, paused]);

  const meta = TYPE_META[toast.type || "info"] || TYPE_META.info;

  return (
    <div
      className="oi-slide-right relative overflow-hidden flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg text-sm text-zinc-800 dark:text-zinc-200"
      role="alert"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <UiIcon name={meta.icon} size={16} className={`${meta.color} shrink-0`} />
      <span className="flex-1 min-w-0">{toast.message}</span>
      <button
        type="button"
        onClick={() => onDismiss?.(toast.id)}
        className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors shrink-0 cursor-pointer"
        aria-label="关闭通知"
      >
        <UiIcon name="x" size={14} />
      </button>
      {duration > 0 && (
        <span
          aria-hidden="true"
          className={`oi-toast-countdown absolute bottom-0 left-0 right-0 h-0.5 ${meta.bar}`}
          style={
            {
              "--oi-toast-duration": `${duration}ms`,
              animationPlayState: paused ? "paused" : "running",
            } as React.CSSProperties
          }
        />
      )}
    </div>
  );
};

export const ToastStack: React.FC<ToastStackProps> = ({
  toasts = [],
  onDismiss,
  duration = 4000,
  className = "",
}) => {
  if (toasts.length === 0) return null;
  return (
    <div
      className={`fixed top-16 sm:top-auto sm:bottom-5 right-4 z-[70] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] ${className}`}
      aria-live="polite"
    >
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} duration={duration} onDismiss={onDismiss} />
      ))}
    </div>
  );
};
export default ToastStack;
