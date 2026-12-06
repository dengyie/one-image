// Source: awesome-ui llms.txt #217
import React, { useEffect, useRef, useState } from "react";

export interface AnimatedCounterProps {
  /** Target final value to count up or tween to */
  target: number;
  /** Initial starting value, default 0 */
  start?: number;
  /** Initial / subsequent transition duration in milliseconds, default 700 */
  duration?: number;
  /** Delay in milliseconds before animation starts, default 0 */
  delay?: number;
  /** Suffix string attached to the number (e.g. "+", "%", "k") */
  suffix?: string;
  /** Prefix string attached to the number (e.g. "$", "¥") */
  prefix?: string;
  /** Optional custom number formatter */
  formatValue?: (value: number) => string;
  className?: string;
  style?: React.CSSProperties;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  target,
  start = 0,
  duration = 700,
  delay = 0,
  suffix = "",
  prefix = "",
  formatValue,
  className = "",
  style,
}) => {
  const [displayValue, setDisplayValue] = useState<number>(start);
  const elRef = useRef<HTMLSpanElement | null>(null);
  const currentRef = useRef<number>(start);
  const hasEnteredRef = useRef<boolean>(false);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined" || prefersReducedMotion() || duration <= 0) {
      hasEnteredRef.current = true;
      currentRef.current = target;
      setDisplayValue(target);
      return;
    }

    let rafId = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const runTween = (from: number, to: number, applyDelay: number) => {
      if (from === to) {
        currentRef.current = to;
        setDisplayValue(to);
        return;
      }
      const begin = () => {
        if (cancelled) return;
        const startTime = performance.now();
        const range = to - from;
        const tick = (now: number) => {
          if (cancelled) return;
          const progress = Math.min(1, Math.max(0, (now - startTime) / duration));
          const next = Math.round(from + easeOutCubic(progress) * range);
          currentRef.current = next;
          setDisplayValue(next);
          if (progress < 1) {
            rafId = requestAnimationFrame(tick);
          } else {
            currentRef.current = to;
            setDisplayValue(to);
          }
        };
        rafId = requestAnimationFrame(tick);
      };
      if (applyDelay > 0) {
        timeoutId = setTimeout(begin, applyDelay);
      } else {
        begin();
      }
    };

    if (hasEnteredRef.current) {
      runTween(currentRef.current, target, 0);
      return () => {
        cancelled = true;
        if (timeoutId) clearTimeout(timeoutId);
        if (rafId) cancelAnimationFrame(rafId);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || hasEnteredRef.current) continue;
          hasEnteredRef.current = true;
          observer.disconnect();
          runTween(currentRef.current, target, delay);
          break;
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(el);

    return () => {
      cancelled = true;
      observer.disconnect();
      if (timeoutId) clearTimeout(timeoutId);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target, duration, delay]);

  const rendered = formatValue ? formatValue(displayValue) : String(displayValue);

  return (
    <span
      ref={elRef}
      className={`font-mono tabular-nums select-none ${className}`}
      style={style}
    >
      {prefix}
      {rendered}
      {suffix}
    </span>
  );
};
export default AnimatedCounter;
