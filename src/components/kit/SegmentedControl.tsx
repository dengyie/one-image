// Source: awesome-ui llms.txt #265
import React from "react";
import { UiIcon, type UiIconName } from "./UiIcon";

export interface SegmentOption {
  value: string;
  label: string;
  /** Optional UiIcon name rendered before the label. */
  icon?: UiIconName;
  /** Optional count chip rendered after the label. */
  badge?: string | number;
}

export interface SegmentedControlProps {
  options: SegmentOption[];
  value?: string;
  onChange?: (value: string) => void;
  /** `pill` (default) docks a sliding thumb into a grey track; `underline` uses a bottom border indicator. */
  variant?: "pill" | "underline";
  size?: "sm" | "md";
  disabled?: boolean;
  fullWidth?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const SegmentedControl: React.FC<SegmentedControlProps> = ({
  options,
  value,
  onChange,
  variant = "pill",
  size = "md",
  disabled = false,
  fullWidth = false,
  ariaLabel = "Options",
  className = "",
}) => {
  const current = value ?? options[0]?.value ?? "";
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === current)
  );
  const segmentCount = options.length;
  const pad = size === "sm" ? "px-2.5" : "px-3.5";
  const height = size === "sm" ? "h-7" : "h-8";

  if (variant === "underline") {
    return (
      <div
        data-segmented-control={variant}
        role="radiogroup"
        aria-label={ariaLabel}
        className={`inline-flex items-stretch border-b border-zinc-200 dark:border-zinc-700 ${className}`}
      >
        {options.map((option) => {
          const active = option.value === current;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active ? "true" : "false"}
              data-segment={option.value}
              data-segment-active={active ? "true" : "false"}
              disabled={disabled}
              onClick={() => !disabled && onChange?.(option.value)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                active
                  ? "border-indigo-600 text-zinc-900 dark:border-indigo-400 dark:text-zinc-100"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
            >
              {option.icon && <UiIcon name={option.icon} size={14} />}
              {option.label}
              {option.badge !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-px font-mono text-[10px] ${
                    active
                      ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                      : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                  }`}
                >
                  {option.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      data-segmented-control={variant}
      role="radiogroup"
      aria-label={ariaLabel}
      className={`relative inline-flex rounded-full bg-zinc-100 p-0.5 dark:bg-zinc-800 ${fullWidth ? "flex w-full" : ""} ${className}`}
    >
      {segmentCount > 0 && (
        <span
          data-segment-thumb
          aria-hidden="true"
          className="absolute inset-y-0.5 rounded-full bg-white shadow-sm transition-[left,width] duration-200 dark:bg-zinc-950"
          style={{
            left: `calc(${(activeIndex / segmentCount) * 100}% + 2px)`,
            width: `calc(${100 / segmentCount}% - 4px)`,
          }}
        />
      )}
      {options.map((option) => {
        const active = option.value === current;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active ? "true" : "false"}
            data-segment={option.value}
            data-segment-active={active ? "true" : "false"}
            disabled={disabled}
            onClick={() => !disabled && onChange?.(option.value)}
            className={`relative z-[1] flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
              active
                ? "text-zinc-900 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            } ${height} ${pad} ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
          >
            {option.icon && <UiIcon name={option.icon} size={14} />}
            {option.label}
            {option.badge !== undefined && (
              <span
                className={`rounded-full px-1.5 py-px font-mono text-[10px] ${
                  active
                    ? "bg-zinc-100 dark:bg-zinc-800"
                    : "bg-white/70 dark:bg-zinc-700/50 text-zinc-500"
                }`}
              >
                {option.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default SegmentedControl;
