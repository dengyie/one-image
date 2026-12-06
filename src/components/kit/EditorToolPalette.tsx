// Source: awesome-ui llms.txt #123
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface PaletteTool {
  id: string;
  icon: React.ReactNode;
  label: string;
  kbd?: string;
  badge?: number;
  disabled?: boolean;
}

export interface EditorToolPaletteProps {
  tools: PaletteTool[];
  orientation?: "horizontal" | "vertical";
  activeId?: string | null;
  activeCount?: number;
  showKbdHints?: boolean;
  activeClassName?: string;
  bare?: boolean;
  onSelect?: (id: string) => void;
  className?: string;
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * EditorToolPalette - floating canvas tool picker with keyboard hints,
 * gliding active pill indicator, and count badge.
 */
export default function EditorToolPalette({
  tools,
  orientation = "horizontal",
  activeId = null,
  activeCount,
  showKbdHints = true,
  activeClassName = "bg-[var(--oi-accent,#059669)] text-[var(--oi-accent-solid-fg,#ffffff)]",
  bare = false,
  onSelect,
  className = "",
}: EditorToolPaletteProps) {
  const vertical = orientation === "vertical";
  const activeIndex = tools.findIndex((t) => t.id === activeId);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [pillRect, setPillRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);

  const measurePill = useCallback(() => {
    const activeBtn = activeIndex >= 0 ? btnRefs.current[activeIndex] : null;
    if (!activeBtn) {
      setPillRect(null);
      return;
    }
    setPillRect({
      left: activeBtn.offsetLeft,
      top: activeBtn.offsetTop,
      width: activeBtn.offsetWidth,
      height: activeBtn.offsetHeight,
    });
  }, [activeIndex]);

  useIsoLayoutEffect(() => {
    measurePill();
  }, [measurePill, tools, orientation]);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(() => measurePill());
    observer.observe(root);
    return () => observer.disconnect();
  }, [measurePill]);

  const shellChrome = bare
    ? ""
    : vertical
      ? "rounded-2xl border border-zinc-200/80 bg-white/90 p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900/90"
      : "rounded-full border border-zinc-200/80 bg-white/90 p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900/90";

  const containerClass = vertical
    ? `relative inline-flex flex-col items-center gap-1 ${shellChrome}`
    : `relative inline-flex items-center gap-1 ${shellChrome}`;

  const hasMeasuredPill = pillRect !== null && pillRect.width > 0 && pillRect.height > 0;

  return (
    <div ref={rootRef} data-tool-palette className={`${containerClass} ${className}`} role="toolbar" aria-orientation={orientation}>
      {hasMeasuredPill && (
        <span
          aria-hidden="true"
          data-palette-pill
          className={`pointer-events-none absolute rounded-full shadow-sm transition-[left,top,width,height] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${activeClassName}`}
          style={{
            left: `${pillRect.left}px`,
            top: `${pillRect.top}px`,
            width: `${pillRect.width}px`,
            height: `${pillRect.height}px`,
          }}
        />
      )}
      {tools.map((tool, idx) => {
        const active = tool.id === activeId;
        return (
          <button
            key={tool.id}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            data-tool={tool.id}
            title={tool.kbd ? `${tool.label} (${tool.kbd})` : tool.label}
            aria-pressed={active}
            disabled={tool.disabled}
            onClick={() => {
              if (!tool.disabled) onSelect?.(tool.id);
            }}
            className={`relative z-[1] flex h-9 items-center justify-center gap-1.5 rounded-full px-2.5 transition-[color,transform,background-color] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
              active
                ? hasMeasuredPill
                  ? "text-white dark:text-zinc-950 font-semibold"
                  : `${activeClassName} shadow-sm font-semibold`
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
            }`}
          >
            <span className="pointer-events-none flex h-4 w-4 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">{tool.icon}</span>
            <span className="hidden lg:inline whitespace-nowrap text-xs font-medium">{tool.label}</span>
            {showKbdHints && tool.kbd ? (
              <kbd
                className={`hidden xl:inline-flex items-center rounded px-1 py-0.5 font-mono text-[10px] leading-none ${
                  active
                    ? "bg-white/20 text-current"
                    : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500"
                }`}
              >
                {tool.kbd}
              </kbd>
            ) : null}
            {active && activeCount != null && activeCount > 0 ? (
              <span data-tool-badge className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-1.5 text-[9px] font-semibold leading-tight text-white shadow-sm">
                {activeCount}
              </span>
            ) : null}
            <span className="sr-only lg:hidden">{tool.label}</span>
          </button>
        );
      })}
    </div>
  );
}
