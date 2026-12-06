// Source: awesome-ui llms.txt #265
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  /** `pill` (default) docks a sliding thumb into a track; `underline` uses a bottom border indicator. */
  variant?: "pill" | "underline";
  size?: "sm" | "md";
  disabled?: boolean;
  fullWidth?: boolean;
  ariaLabel?: string;
  className?: string;
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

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

  const trackRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [thumbRect, setThumbRect] = useState<{ left: number; width: number } | null>(null);

  const measureThumb = useCallback(() => {
    const activeBtn = buttonRefs.current[activeIndex];
    if (!activeBtn) {
      setThumbRect(null);
      return;
    }
    setThumbRect({ left: activeBtn.offsetLeft, width: activeBtn.offsetWidth });
  }, [activeIndex]);

  useIsoLayoutEffect(() => {
    if (variant !== "pill") return;
    measureThumb();
  }, [variant, measureThumb, options]);

  useEffect(() => {
    if (variant !== "pill" || typeof ResizeObserver === "undefined") return;
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(() => measureThumb());
    observer.observe(track);
    return () => observer.disconnect();
  }, [variant, measureThumb]);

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
              className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 cursor-pointer ${
                active
                  ? "border-emerald-600 text-zinc-900 dark:border-emerald-400 dark:text-zinc-100"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
            >
              {option.icon && <UiIcon name={option.icon} size={14} />}
              {option.label}
              {option.badge !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-px font-mono text-[10px] ${
                    active
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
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
      ref={trackRef}
      data-segmented-control={variant}
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={(e) => {
        if (disabled || segmentCount === 0) return
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return
        e.preventDefault()
        let nextIdx = activeIndex
        if (e.key === 'ArrowRight') nextIdx = (activeIndex + 1) % segmentCount
        else if (e.key === 'ArrowLeft') nextIdx = (activeIndex - 1 + segmentCount) % segmentCount
        else if (e.key === 'Home') nextIdx = 0
        else if (e.key === 'End') nextIdx = segmentCount - 1
        const nextOpt = options[nextIdx]
        if (nextOpt) {
          onChange?.(nextOpt.value)
          buttonRefs.current[nextIdx]?.focus()
        }
      }}
      className={`relative ${fullWidth ? "flex w-full" : "inline-flex"} rounded-full bg-zinc-100 p-0.5 dark:bg-zinc-800 ${className}`}
    >
      {segmentCount > 0 && (
        <span
          data-segment-thumb
          aria-hidden="true"
          className="absolute inset-y-0.5 rounded-full bg-white shadow-sm transition-[left,width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-zinc-950"
          style={
            thumbRect && thumbRect.width > 0
              ? { left: `${thumbRect.left}px`, width: `${thumbRect.width}px` }
              : {
                  left: `calc(${(activeIndex / segmentCount) * 100}% + 2px)`,
                  width: `calc(${100 / segmentCount}% - 4px)`,
                }
          }
        />
      )}
      {options.map((option, idx) => {
        const active = option.value === current;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active ? "true" : "false"}
            tabIndex={active ? 0 : -1}
            data-segment={option.value}
            data-segment-active={active ? "true" : "false"}
            disabled={disabled}
            onClick={() => !disabled && onChange?.(option.value)}
            className={`relative z-[1] flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 cursor-pointer ${
              fullWidth ? "flex-1" : ""
            } ${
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
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-white/70 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300"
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
