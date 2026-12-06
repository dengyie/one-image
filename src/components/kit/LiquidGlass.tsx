// Source: awesome-ui llms.txt #216
import React, { useRef } from "react";

export interface LiquidGlassProps {
  children?: React.ReactNode;
  /**
   * Visual preset variant:
   * - 'capsule': Rounded-full floating pill / toolbar dock
   * - 'card': Rounded-2xl / rounded-3xl content card / modal pane
   * - 'sidebar': Edge-anchored translucent navigation panel
   */
  variant?: "capsule" | "card" | "sidebar";
  /**
   * Material density / blur intensity:
   * - 'light': Subtle sheer frosting (backdrop-blur-md)
   * - 'regular': Apple standard Liquid Glass (backdrop-blur-xl, saturate-180%)
   * - 'thick': Heavy frosted glass for high-contrast backdrops (backdrop-blur-2xl)
   */
  intensity?: "light" | "regular" | "thick";
  /**
   * Enable dynamic pointer-tracking refractive specular highlight
   */
  interactive?: boolean;
  /**
   * Enable subtle 3D tilt transformation on pointer move
   */
  enableTilt?: boolean;
  /**
   * Max tilt degrees (default 4)
   */
  maxTilt?: number;
  /**
   * Custom specular glare opacity (0 - 1, default 0.35)
   */
  glareOpacity?: number;
  overflowVisible?: boolean;
  padding?: "default" | "compact" | "none";
  contentClassName?: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

function numOr(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v));
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const LiquidGlass: React.FC<LiquidGlassProps> = ({
  children,
  variant = "card",
  intensity = "regular",
  interactive = true,
  enableTilt = false,
  maxTilt: maxTiltProp = 4,
  glareOpacity: glareOpacityProp = 0.35,
  overflowVisible = false,
  padding = "default",
  contentClassName = "",
  className = "",
  style,
  onClick,
}) => {
  // Sanitize numeric props (TS types are compile-time only; plain-JS callers
  // could pass strings that would land inside CSS values).
  const glareOpacity = numOr(glareOpacityProp, 0.35, 0, 1);
  const maxTilt = numOr(maxTiltProp, 4, 0, 90);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const latestPointerRef = useRef<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive && !enableTilt) return;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    latestPointerRef.current = { x: e.clientX, y: e.clientY };
    if (rafRef.current !== null) return;

    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const el = containerRef.current;
      const pt = latestPointerRef.current;
      if (!el || !pt) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.width <= 0 || rect.height <= 0) return;

      const x = pt.x - rect.left;
      const y = pt.y - rect.top;

      const gxPercent = ((x / rect.width) * 100).toFixed(1);
      const gyPercent = ((y / rect.height) * 100).toFixed(1);

      if (interactive && glareRef.current) {
        const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
        glareRef.current.style.opacity = glareOpacity.toString();
        glareRef.current.style.mixBlendMode = isDark ? "overlay" : "normal";
        glareRef.current.style.background = isDark
          ? `radial-gradient(circle at ${gxPercent}% ${gyPercent}%, rgba(255,255,255,0.8) 0%, rgba(255,255,255,0.2) 35%, transparent 65%)`
          : `radial-gradient(circle at ${gxPercent}% ${gyPercent}%, rgba(255,255,255,0.92) 0%, rgba(16,185,129,0.14) 38%, transparent 68%)`;
      }

      if (enableTilt && variant !== "sidebar") {
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const ry = ((x - centerX) / centerX) * maxTilt;
        const rx = -((y - centerY) / centerY) * maxTilt;
        el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-1px)`;
        el.style.transition = "transform 0.1s ease-out, box-shadow 0.3s ease";
      }
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (glareRef.current) {
      glareRef.current.style.opacity = "0";
    }
    const el = containerRef.current;
    if (el && enableTilt) {
      el.style.transform = "";
      el.style.transition = "transform 0.4s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.3s ease";
    }
  };

  // Variant geometry & padding (conditional padding avoids Tailwind v4 utility cascade collisions)
  const padMap = {
    capsule: padding === "none" ? "" : padding === "compact" ? "px-2.5 py-1.5" : "px-5 py-2.5",
    card: padding === "none" ? "" : padding === "compact" ? "p-3.5" : "p-6",
    sidebar: padding === "compact" ? "p-2.5" : "",
  }[variant];

  const variantClasses = {
    capsule: `rounded-full ${padMap} inline-flex items-center`,
    card: `rounded-2xl sm:rounded-3xl ${padMap} block`,
    sidebar: `rounded-none border-r h-full ${padMap} block`,
  }[variant];

  // Material blur & vibrancy density
  const intensityClasses = {
    light: "backdrop-blur-md backdrop-saturate-150",
    regular: "backdrop-blur-xl backdrop-saturate-[180%]",
    thick: "backdrop-blur-2xl backdrop-saturate-[200%]",
  }[intensity];

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      style={style}
      className={`liquid-glass-pane relative ${overflowVisible ? "overflow-visible" : "overflow-hidden"} text-[#1d1d1f] dark:text-[#f5f5f7] select-none transition-shadow duration-300 ${variantClasses} ${intensityClasses}
        bg-white/78 dark:bg-[#14171f]/74
        contrast-more:bg-white contrast-more:dark:bg-[#14171f] contrast-more:backdrop-blur-none
        motion-reduce:transform-none motion-reduce:transition-none
        border border-stone-300/75 dark:border-white/12
        shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.8),inset_0_-1px_1px_0_rgba(0,0,0,0.05),0_8px_30px_rgba(28,25,23,0.07)]
        dark:shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.18),inset_0_-1px_1px_0_rgba(0,0,0,0.42),0_12px_40px_rgba(0,0,0,0.38)]
        hover:shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.9),inset_0_-1px_1px_0_rgba(0,0,0,0.07),0_14px_42px_rgba(28,25,23,0.1)]
        dark:hover:shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.24),inset_0_-1px_1px_0_rgba(0,0,0,0.48),0_16px_48px_rgba(0,0,0,0.48)]
        ${className}`}
    >
      {/* Specular refractive rim caustics sheen layer */}
      {interactive && (
        <div
          ref={glareRef}
          aria-hidden="true"
          className="liquid-glass-glare pointer-events-none absolute inset-0 z-0 rounded-[inherit] opacity-0 transition-opacity duration-300"
          style={{
            mixBlendMode: "overlay",
          }}
        />
      )}

      {/* Micro-frost edge reflection ring */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] ring-1 ring-inset ring-white/30 dark:ring-white/10"
      />

      {/* Content wrapper */}
      <div className={`relative z-10 h-full w-full ${contentClassName}`}>{children}</div>
    </div>
  );
};
