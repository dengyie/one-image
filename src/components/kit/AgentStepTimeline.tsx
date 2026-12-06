// Source: awesome-ui llms.txt #28
import React from "react";
import { UiIcon, type UiIconName } from "./UiIcon";

export interface AgentStep {
  id: string | number;
  title: string;
  description?: string;
  status: "pending" | "running" | "done" | "error";
  duration?: string;
}

export interface AgentStepTimelineProps {
  steps: AgentStep[];
  compact?: boolean;
  className?: string;
}

const STATUS_META: Record<AgentStep["status"], { icon: UiIconName; cls: string; pulse?: boolean }> = {
  pending: { icon: "clock", cls: "text-zinc-400 dark:text-zinc-500 bg-zinc-100 dark:bg-zinc-800/80" },
  running: { icon: "loader", cls: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 ring-1 ring-emerald-500/30", pulse: true },
  done: { icon: "check-circle", cls: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/12" },
  error: { icon: "circle-x", cls: "text-rose-500 bg-rose-500/12" },
};

export const AgentStepTimeline: React.FC<AgentStepTimelineProps> = ({
  steps = [],
  compact = false,
  className = "",
}) => {
  if (steps.length === 0) return null;
  const badgeSize = compact ? "w-5 h-5" : "w-7 h-7";
  const iconSize = compact ? 12 : 15;
  const connectorOffset = compact ? "left-[9px] top-5 bottom-[-10px]" : "left-[13px] top-7 bottom-[-16px]";

  return (
    <ol className={`relative ${compact ? "space-y-2.5" : "space-y-4"} ${className}`}>
      {steps.map((step, i) => {
        const meta = STATUS_META[step.status] || STATUS_META.pending;
        const isLast = i === steps.length - 1;
        return (
          <li key={step.id} className="relative flex items-start gap-2.5">
            {!isLast && (
              <span
                aria-hidden="true"
                className={`absolute ${connectorOffset} w-px transition-colors duration-300 ${
                  step.status === "done" ? "bg-emerald-400/70 dark:bg-emerald-700" : "bg-zinc-200 dark:bg-zinc-700/80"
                }`}
              />
            )}
            <span className={`relative z-10 flex items-center justify-center ${badgeSize} rounded-full shrink-0 transition-colors duration-200 ${meta.cls}`}>
              <UiIcon name={meta.icon} size={iconSize} className={meta.pulse ? "animate-spin" : ""} />
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`${compact ? "text-xs" : "text-sm"} font-medium transition-colors ${
                    step.status === "pending"
                      ? "text-zinc-400 dark:text-zinc-500"
                      : step.status === "running"
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-zinc-800 dark:text-zinc-200"
                  }`}
                >
                  {step.title}
                </span>
                {step.duration && <span className="text-[10px] font-mono text-zinc-400 tabular-nums">{step.duration}</span>}
              </div>
              {step.description && (
                <div className={`mt-0.5 ${compact ? "text-[11px]" : "text-xs"} text-zinc-500 dark:text-zinc-400`}>
                  {step.description}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
};
export default AgentStepTimeline;
