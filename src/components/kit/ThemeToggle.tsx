// Source: awesome-ui llms.txt #10
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Sun, Moon, Monitor } from "./UiIcon";
import {
  DAY_THEME_COLOR,
  NIGHT_THEME_COLOR,
  normalizeThemePreference,
  resolveThemeMode,
} from "../../application/theme";

export type ThemeMode = "auto" | "light" | "dark";

export interface ThemeToggleProps {
  storageKey?: string;
  compact?: boolean;
  value?: ThemeMode;
  onChange?: (mode: ThemeMode, resolved: "light" | "dark") => void;
  className?: string;
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  ariaLabel: string;
  title: string;
  activeIconCls: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    mode: "light",
    label: "白天",
    ariaLabel: "白天主题",
    title: "白天主题（日光画室）",
    activeIconCls: "text-amber-500",
    Icon: Sun,
  },
  {
    mode: "dark",
    label: "夜晚",
    ariaLabel: "夜晚主题",
    title: "夜晚主题（深空暗房）",
    activeIconCls: "text-sky-400",
    Icon: Moon,
  },
  {
    mode: "auto",
    label: "自动",
    ariaLabel: "自动按昼夜时段切换",
    title: "自动按昼夜时段切换 (07:00–19:00 白天)",
    activeIconCls: "text-emerald-600 dark:text-emerald-400",
    Icon: Monitor,
  },
];

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  storageKey = "oneimage-theme",
  compact = false,
  value,
  onChange,
  className = "",
}) => {
  const isControlled = value !== undefined;
  const [innerMode, setInnerMode] = useState<ThemeMode>(value ?? "auto");
  const mode = value ?? innerMode;

  useEffect(() => {
    if (value !== undefined) setInnerMode(value);
  }, [value]);

  const resolveLocal = useCallback((m: ThemeMode): "light" | "dark" => {
    const prefersDark =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    return resolveThemeMode(m, prefersDark, new Date().getHours());
  }, []);

  const applyTheme = useCallback(
    (nextMode: ThemeMode, persist = true) => {
      const resolved = resolveLocal(nextMode);
      if (isControlled) {
        onChange?.(nextMode, resolved);
        return;
      }
      if (typeof document !== "undefined") {
        document.documentElement.dataset.theme = nextMode;
        document.documentElement.dataset.resolvedTheme = resolved;
        document.documentElement.style.colorScheme = resolved;
        document.documentElement.classList.toggle("dark", resolved === "dark");
        const themeMeta = document.querySelector('meta[name="theme-color"]');
        if (themeMeta) {
          themeMeta.setAttribute("content", resolved === "dark" ? NIGHT_THEME_COLOR : DAY_THEME_COLOR);
        }
      }
      setInnerMode(nextMode);
      if (persist) {
        try {
          localStorage.setItem(storageKey, nextMode);
        } catch {
          // Ignore storage quota / privacy mode restrictions
        }
      }
      onChange?.(nextMode, resolved);
    },
    [isControlled, onChange, resolveLocal, storageKey],
  );

  useEffect(() => {
    if (isControlled) return undefined;
    let initial: ThemeMode = "auto";
    try {
      initial = normalizeThemePreference(localStorage.getItem(storageKey));
    } catch {
      initial = "auto";
    }
    applyTheme(initial, false);
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      let current: string | null = "auto";
      try {
        current = localStorage.getItem(storageKey) || "auto";
      } catch {
        current = "auto";
      }
      if (current === "auto") applyTheme("auto", false);
    };
    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, [isControlled, storageKey, applyTheme]);

  const activeIndex = Math.max(0, OPTIONS.findIndex((o) => o.mode === mode));
  const trackRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [thumbRect, setThumbRect] = useState<{ left: number; width: number } | null>(null);

  const measureThumb = useCallback(() => {
    const btn = btnRefs.current[activeIndex];
    if (!btn) {
      setThumbRect(null);
      return;
    }
    setThumbRect({ left: btn.offsetLeft, width: btn.offsetWidth });
  }, [activeIndex]);

  useIsoLayoutEffect(() => {
    measureThumb();
  }, [measureThumb, compact]);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const el = trackRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => measureThumb());
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureThumb]);

  const btnPadding = compact ? "px-2 py-1" : "px-2.5 py-1";

  return (
    <div
      ref={trackRef}
      data-theme-toggle
      className={`relative inline-flex items-center p-0.5 rounded-full bg-stone-200/80 dark:bg-zinc-800/85 border border-stone-300/70 dark:border-zinc-700/80 text-xs font-medium text-zinc-500 dark:text-zinc-400 select-none ${className}`}
      role="group"
      aria-label="切换白天与夜晚主题"
    >
      <span
        aria-hidden="true"
        data-theme-pill
        className="pointer-events-none absolute inset-y-0.5 rounded-full bg-white dark:bg-zinc-900 shadow-xs transition-[left,width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={
          thumbRect && thumbRect.width > 0
            ? { left: `${thumbRect.left}px`, width: `${thumbRect.width}px` }
            : {
                left: `calc(${(activeIndex / OPTIONS.length) * 100}% + 2px)`,
                width: `calc(${100 / OPTIONS.length}% - 4px)`,
              }
        }
      />
      {OPTIONS.map((opt, idx) => {
        const active = opt.mode === mode;
        const Icon = opt.Icon;
        return (
          <button
            key={opt.mode}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            data-theme-option={opt.mode}
            onClick={() => applyTheme(opt.mode)}
            aria-pressed={active}
            aria-label={opt.ariaLabel}
            className={`relative z-[1] flex items-center justify-center gap-1 ${btnPadding} rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              active
                ? "text-zinc-900 dark:text-zinc-100 font-semibold"
                : "hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
            title={opt.title}
          >
            <Icon className={`w-3.5 h-3.5 transition-colors ${active ? opt.activeIconCls : ""}`} />
            {!compact && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
};
export default ThemeToggle;
