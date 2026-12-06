// Source: awesome-ui llms.txt #74
import React from "react";

export interface StepSliderProps {
  /** Discrete stops, e.g. ["+0k", "+1k", "+5k"]. */
  steps: string[];
  /** Zero-based selected index. */
  value?: number;
  onChange?: (index: number, step: string) => void;
  /** Marks steps from index+1 as emphasized (paid tiers). */
  highlightFrom?: number;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export const StepSlider: React.FC<StepSliderProps> = ({
  steps,
  value = 0,
  onChange,
  highlightFrom,
  label,
  disabled = false,
  className = "",
}) => {
  const count = steps.length;
  const lastIndex = Math.max(0, count - 1);
  const safeValue = count > 0 ? Math.min(lastIndex, Math.max(0, value)) : 0;
  const ratio = count > 1 ? safeValue / lastIndex : 0;
  const highlightIndex = highlightFrom === undefined ? lastIndex + 1 : highlightFrom;
  const trackInsetPct = count > 1 ? (0.5 / count) * 100 : 50;
  const trackSpanPct = count > 1 ? ((count - 1) / count) * 100 : 0;

  return (
    <div className={`w-full ${className}`}>
      {label && (
        <p className="mb-2 text-xs font-medium text-zinc-800 dark:text-zinc-200">{label}</p>
      )}
      <div
        role="slider"
        tabIndex={disabled || count === 0 ? -1 : 0}
        aria-label={label || "Step slider"}
        aria-valuemin={0}
        aria-valuemax={lastIndex}
        aria-valuenow={safeValue}
        aria-valuetext={steps[safeValue]}
        aria-disabled={disabled || undefined}
        onKeyDown={(event) => {
          if (disabled || count === 0) return;
          if (event.key === "ArrowRight") {
            event.preventDefault();
            if (safeValue < lastIndex) onChange?.(safeValue + 1, steps[safeValue + 1]);
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            if (safeValue > 0) onChange?.(safeValue - 1, steps[safeValue - 1]);
          } else if (event.key === "Home") {
            event.preventDefault();
            onChange?.(0, steps[0]);
          } else if (event.key === "End") {
            event.preventDefault();
            onChange?.(lastIndex, steps[lastIndex]);
          }
        }}
        className="group/slider relative flex cursor-pointer items-start pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
      >
        {/* Track aligned directly along stop centers */}
        {count > 1 && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 h-1 -translate-y-1/2 rounded-full bg-zinc-200 dark:bg-zinc-700"
              style={{ left: `${trackInsetPct}%`, width: `${trackSpanPct}%` }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 h-1 -translate-y-1/2 rounded-full bg-emerald-500 transition-[width] duration-150 ease-out"
              style={{ left: `${trackInsetPct}%`, width: `${ratio * trackSpanPct}%` }}
            />
          </>
        )}
        {/* Click targets + stops */}
        {steps.map((step, index) => {
          const reached = index <= safeValue;
          const highlighted = index >= highlightIndex;
          return (
            <button
              key={step + index}
              type="button"
              tabIndex={-1}
              disabled={disabled}
              aria-label={step}
              aria-pressed={index === safeValue}
              onClick={(event) => {
                event.stopPropagation();
                onChange?.(index, step);
              }}
              className="relative z-10 flex flex-1 flex-col items-center focus-visible:outline-none cursor-pointer"
            >
              <span
                className={`h-3 w-3 rounded-full border-2 transition-[background-color,border-color,transform] duration-150 ${
                  index === safeValue ? "scale-110" : ""
                } ${
                  reached
                    ? "border-emerald-500 bg-emerald-500"
                    : highlighted
                      ? "border-emerald-300 bg-white dark:border-emerald-700 dark:bg-zinc-900"
                      : "border-zinc-300 bg-white dark:border-zinc-600 dark:bg-zinc-900"
                } ${disabled ? "opacity-50" : ""}`}
              />
              <span
                className={`mt-1.5 whitespace-nowrap font-mono text-[10px] transition-colors ${
                  index === safeValue
                    ? "font-semibold text-emerald-600 dark:text-emerald-400"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                {step}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
export default StepSlider;
