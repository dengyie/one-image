// Source: awesome-ui llms.txt #218
import React, { useEffect, useRef } from "react";

export interface SpotlightGlareCardProps {
  children?: React.ReactNode;
  /** Glare highlight intensity (0-1), default 0.35 */
  glareOpacity?: number;
  /** Glare gradient radius in percentage, default 55% */
  glareRadius?: number;
  /** Enable subtle 3D tilt transformation */
  enableTilt?: boolean;
  /** Max tilt degrees, default 4 */
  maxTilt?: number;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

const numOr = (v: unknown, fallback: number, min = -Infinity, max = Infinity): number => {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v));
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export const SpotlightGlareCard: React.FC<SpotlightGlareCardProps> = ({
  children,
  glareOpacity: glareOpacityProp = 0.35,
  glareRadius: glareRadiusProp = 55,
  enableTilt = false,
  maxTilt: maxTiltProp = 4,
  className = "",
  style,
  onClick,
}) => {
  const glareOpacity = numOr(glareOpacityProp, 0.35, 0, 1);
  const glareRadius = numOr(glareRadiusProp, 55, 0, 100);
  const maxTilt = numOr(maxTiltProp, 4, 0, 90);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const latestPointerRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion()) return;
    latestPointerRef.current = { x: e.clientX, y: e.clientY };
    if (rafRef.current !== null) return;

    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const card = cardRef.current;
      const glare = glareRef.current;
      const pt = latestPointerRef.current;
      if (!card || !pt) return;
      const rect = card.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = pt.x - rect.left;
      const y = pt.y - rect.top;
      const gx = ((x / rect.width) * 100).toFixed(1);
      const gy = ((y / rect.height) * 100).toFixed(1);

      if (glare) {
        glare.style.opacity = String(glareOpacity);
        glare.style.background = `radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,0.75) 0%, rgba(16,185,129,0.14) 32%, transparent ${glareRadius}%)`;
      }
      if (enableTilt) {
        const rx = (-((y - rect.height / 2) / (rect.height / 2)) * maxTilt).toFixed(2);
        const ry = (((x - rect.width / 2) / (rect.width / 2)) * maxTilt).toFixed(2);
        card.style.transition = "transform 100ms ease-out, box-shadow 300ms ease";
        card.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-1px)`;
      }
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const card = cardRef.current;
    const glare = glareRef.current;
    if (glare) {
      glare.style.opacity = "0";
    }
    if (card && enableTilt) {
      card.style.transition = "transform 360ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 300ms ease";
      card.style.transform = "";
    }
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      style={style}
      className={`group/spotlight relative overflow-hidden rounded-2xl bg-white/90 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm transition-shadow duration-300 hover:shadow-md ${className}`}
    >
      <div
        ref={glareRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-300"
        style={{ mixBlendMode: "overlay" }}
      />
      <div className="relative z-0 h-full w-full">{children}</div>
    </div>
  );
};
export default SpotlightGlareCard;
