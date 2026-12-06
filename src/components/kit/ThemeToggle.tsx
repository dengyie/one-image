// Source: awesome-ui llms.txt #10
import React, { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "./UiIcon";

export type ThemeMode = "auto" | "light" | "dark";

export interface ThemeToggleProps {
  storageKey?: string;
  compact?: boolean;
  value?: ThemeMode;
  onChange?: (mode: ThemeMode, resolved: "light" | "dark") => void;
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  storageKey = "oneimage-theme",
  compact = false,
  value,
  onChange,
  className = "",
}) => {
  const [mode, setMode] = useState<ThemeMode>(value ?? "dark");

  useEffect(() => {
    if (value) setMode(value);
  }, [value]);

  const resolveTheme = (m: ThemeMode): "light" | "dark" => {
    if (m === "light" || m === "dark") return m;
    const prefersDark =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "dark" : "light";
  };

  const applyTheme = (nextMode: ThemeMode, persist = true) => {
    const resolved = resolveTheme(nextMode);
    document.documentElement.dataset.theme = nextMode;
    document.documentElement.dataset.resolvedTheme = resolved;
    document.documentElement.style.colorScheme = resolved;
    document.documentElement.classList.toggle("dark", resolved === "dark");
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", resolved === "dark" ? "#0c0e11" : "#f5f6f8");
    }
    setMode(nextMode);
    if (persist) {
      try {
        localStorage.setItem(storageKey, nextMode);
      } catch {
        // Ignore storage quota / privacy mode restrictions
      }
    }
    onChange?.(nextMode, resolved);
  };

  useEffect(() => {
    let initial: ThemeMode = value ?? "dark";
    if (value === undefined) {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw === "auto" || raw === "light" || raw === "dark") initial = raw;
      } catch {
        // Ignore storage access failure
      }
      applyTheme(initial, false);
    }
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (value !== undefined) {
        if (value === "auto") applyTheme("auto", false);
        return;
      }
      let current: string | null = "dark";
      try {
        current = localStorage.getItem(storageKey) || "dark";
      } catch {
        current = "dark";
      }
      if (current === "auto") applyTheme("auto", false);
    };
    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, [storageKey, value]);

  const btnPadding = compact ? "px-2 py-1" : "px-2.5 py-1";

  return (
    <div
      className={`inline-flex items-center p-0.5 rounded-full bg-zinc-100/90 dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/80 text-xs font-medium text-zinc-500 dark:text-zinc-400 select-none ${className}`}
      role="group"
      aria-label="切换界面主题"
    >
      <button
        type="button"
        onClick={() => applyTheme("auto")}
        aria-pressed={mode === "auto"}
        className={`flex items-center gap-1 ${btnPadding} rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
          mode === "auto"
            ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs font-semibold"
            : "hover:text-zinc-900 dark:hover:text-zinc-100"
        }`}
        title="跟随系统外观"
      >
        <Monitor className="w-3.5 h-3.5" />
        {!compact && <span>自动</span>}
      </button>

      <button
        type="button"
        onClick={() => applyTheme("light")}
        aria-pressed={mode === "light"}
        className={`flex items-center gap-1 ${btnPadding} rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
          mode === "light"
            ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs font-semibold"
            : "hover:text-zinc-900 dark:hover:text-zinc-100"
        }`}
        title="浅色工作台"
      >
        <Sun className="w-3.5 h-3.5" />
        {!compact && <span>浅色</span>}
      </button>

      <button
        type="button"
        onClick={() => applyTheme("dark")}
        aria-pressed={mode === "dark"}
        className={`flex items-center gap-1 ${btnPadding} rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
          mode === "dark"
            ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs font-semibold"
            : "hover:text-zinc-900 dark:hover:text-zinc-100"
        }`}
        title="深色暗房"
      >
        <Moon className="w-3.5 h-3.5" />
        {!compact && <span>深色</span>}
      </button>
    </div>
  );
};
