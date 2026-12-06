// Source: awesome-ui llms.txt #125
import React, { useEffect, useRef, useState } from "react";
import { UiIcon } from "./UiIcon";
import { useEscapeHandler } from "../../application/escape-stack";

export interface ZoomControlBarProps {
  value?: number;
  min?: number;
  max?: number;
  step?: number;
  variant?: "stepper" | "dropdown" | "slider";
  presets?: number[];
  showFit?: boolean;
  showUndoRedo?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  menuPlacement?: "top" | "bottom";
  fitLabel?: string;
  undoLabel?: string;
  redoLabel?: string;
  zoomInLabel?: string;
  zoomOutLabel?: string;
  onZoomChange?: (value: number) => void;
  onFit?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  className?: string;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const iconButton =
  "flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-35 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 cursor-pointer";

/**
 * ZoomControlBar - canvas viewport zoom control with stepper / dropdown / slider variants and optional undo-redo pair.
 */
export function ZoomControlBar({
  value = 100,
  min = 10,
  max = 400,
  step = 10,
  variant = "stepper",
  presets = [25, 50, 100, 150, 200],
  showFit = false,
  showUndoRedo = false,
  canUndo = true,
  canRedo = true,
  menuPlacement = "bottom",
  fitLabel = "适应屏幕",
  undoLabel = "撤销",
  redoLabel = "重做",
  zoomInLabel = "放大",
  zoomOutLabel = "缩小",
  onZoomChange,
  onFit,
  onUndo,
  onRedo,
  className = "",
}: ZoomControlBarProps) {
  const [zoom, setZoom] = useState(() => clamp(value, min, max));
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setZoom(clamp(value, min, max));
  }, [value, min, max]);

  useEscapeHandler(open && variant === "dropdown", () => setOpen(false));

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [open]);

  const change = (next: number) => {
    const clamped = clamp(Math.round(next), min, max);
    setZoom(clamped);
    onZoomChange?.(clamped);
  };

  const container =
    "inline-flex items-center gap-0.5 rounded-xl border border-zinc-200/80 bg-white/85 px-1 py-0.5 shadow-sm backdrop-blur-md dark:border-zinc-700/70 dark:bg-zinc-900/85";

  const percent = (
    <button
      type="button"
      data-zoom-value
      onClick={() => variant === "dropdown" && setOpen((prev) => !prev)}
      aria-expanded={variant === "dropdown" ? open : undefined}
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-mono font-medium text-zinc-700 tabular-nums transition-colors dark:text-zinc-200 ${
        variant === "dropdown" ? "hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer" : "cursor-default"
      }`}
    >
      <span>{zoom}%</span>
      {variant === "dropdown" ? <UiIcon name="chevron-down" size={12} className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`} /> : null}
    </button>
  );

  const menuPosClass = menuPlacement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5";

  return (
    <div ref={rootRef} data-zoom-control className={`${container} ${className}`}>
      {showUndoRedo ? (
        <>
          <button type="button" data-zoom-undo title={undoLabel} aria-label={undoLabel} disabled={!canUndo} onClick={() => onUndo?.()} className={iconButton}>
            <UiIcon name="undo" size={15} />
          </button>
          <button type="button" data-zoom-redo title={redoLabel} aria-label={redoLabel} disabled={!canRedo} onClick={() => onRedo?.()} className={iconButton}>
            <UiIcon name="redo" size={15} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-zinc-200 dark:bg-zinc-700" />
        </>
      ) : null}

      {variant === "stepper" ? (
        <>
          <button type="button" data-zoom-out title={zoomOutLabel} aria-label={zoomOutLabel} disabled={zoom <= min} onClick={() => change(zoom - step)} className={iconButton}>
            <UiIcon name="zoom-out" size={15} />
          </button>
          {percent}
          <button type="button" data-zoom-in title={zoomInLabel} aria-label={zoomInLabel} disabled={zoom >= max} onClick={() => change(zoom + step)} className={iconButton}>
            <UiIcon name="zoom-in" size={15} />
          </button>
        </>
      ) : null}

      {variant === "dropdown" ? (
        <div className="relative flex items-center">
          <button type="button" data-zoom-out title={zoomOutLabel} aria-label={zoomOutLabel} disabled={zoom <= min} onClick={() => change(zoom - step)} className={iconButton}>
            <UiIcon name="minus" size={14} />
          </button>
          {percent}
          <button type="button" data-zoom-in title={zoomInLabel} aria-label={zoomInLabel} disabled={zoom >= max} onClick={() => change(zoom + step)} className={iconButton}>
            <UiIcon name="plus" size={14} />
          </button>
          {open ? (
            <div data-zoom-menu className={`oi-scale-pop absolute right-0 ${menuPosClass} z-30 w-28 rounded-xl border border-zinc-200 bg-white py-1 shadow-xl dark:border-zinc-700 dark:bg-zinc-900`}>
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  data-zoom-preset={preset}
                  onClick={() => {
                    change(preset);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs font-mono tabular-nums hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer ${
                    preset === zoom ? "font-semibold text-emerald-600 dark:text-emerald-400" : "text-zinc-700 dark:text-zinc-200"
                  }`}
                >
                  <span>{preset}%</span>
                  {preset === zoom && <UiIcon name="check" size={12} />}
                </button>
              ))}
              {showFit ? (
                <button
                  type="button"
                  data-zoom-fit
                  onClick={() => {
                    onFit?.();
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-1.5 border-t border-zinc-100 px-3 py-1.5 text-left text-xs text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <UiIcon name="maximize" size={12} />
                  <span>{fitLabel}</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {variant === "slider" ? (
        <>
          <input
            data-zoom-slider
            type="range"
            min={min}
            max={max}
            step={step}
            value={zoom}
            onChange={(e) => change(Number(e.target.value))}
            className="h-1.5 w-24 cursor-pointer appearance-none rounded-full bg-zinc-200 accent-emerald-600 dark:bg-zinc-700"
            aria-label="Zoom level"
          />
          {percent}
        </>
      ) : null}

      {showFit && variant !== "dropdown" ? (
        <button type="button" data-zoom-fit title={fitLabel} aria-label={fitLabel} onClick={() => onFit?.()} className={iconButton}>
          <UiIcon name="maximize" size={15} />
        </button>
      ) : null}
    </div>
  );
}
export default ZoomControlBar;
