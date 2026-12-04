// Source: awesome-ui llms.txt #123
import React from "react";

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
  onSelect?: (id: string) => void;
  className?: string;
}

/**
 * EditorToolPalette - floating canvas tool picker with keyboard hints, active-tool highlight and count badge.
 */
export default function EditorToolPalette({
  tools,
  orientation = "horizontal",
  activeId = null,
  activeCount,
  showKbdHints = true,
  activeClassName = "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950",
  onSelect,
  className = "",
}: EditorToolPaletteProps) {
  const vertical = orientation === "vertical";
  const containerClass = vertical
    ? "inline-flex flex-col items-center gap-1 rounded-2xl border border-zinc-200/80 bg-white/90 p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900/90"
    : "inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white/90 p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900/90";

  return (
    <div data-tool-palette className={`${containerClass} ${className}`} role="toolbar" aria-orientation={orientation}>
      {tools.map((tool) => {
        const active = tool.id === activeId;
        return (
          <button
            key={tool.id}
            type="button"
            data-tool={tool.id}
            title={tool.kbd ? `${tool.label} (${tool.kbd})` : tool.label}
            aria-pressed={active}
            disabled={tool.disabled}
            onClick={() => {
              if (!tool.disabled) onSelect?.(tool.id);
            }}
            className={`relative flex h-9 items-center justify-center gap-1.5 rounded-full px-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 ${
              active
                ? `${activeClassName} shadow-sm font-semibold`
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
              <span data-tool-badge className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-1.5 text-[9px] font-semibold leading-tight text-white">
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
