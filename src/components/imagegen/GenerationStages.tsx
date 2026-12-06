import React, { useEffect, useState } from 'react'
import { UiIcon, type UiIconName } from '../ui/UiIcon'
import { AgentStepTimeline, StreamingProgressBar, type AgentStep } from '../kit'

/**
 * The generation wait state, designed against the "did it hang?" anxiety:
 * a shimmering canvas-shaped placeholder, a stage ladder that advances with
 * elapsed time (normalized against the model's own upstream budget), and a live
 * elapsed-seconds counter.
 */
interface GenerationStagesProps {
  /** The model's upstream budget in ms; stages advance relative to it. */
  timeoutMs: number
  /** Number of images in flight; shown in the stage copy. */
  count: number
  /** Override the ladder copy — e.g. the video surface's own cadence. */
  stages?: { at: number; icon: UiIconName; label: string }[]
}

const STAGES: { at: number; icon: UiIconName; label: (count: number) => string }[] = [
  { at: 0, icon: 'cloud', label: (n) => (n > 1 ? `提交 ${n} 个并行请求…` : '已提交请求…') },
  { at: 0.18, icon: 'sparkles', label: () => '构思画面…' },
  { at: 0.45, icon: 'brush', label: () => '绘制细节…' },
  { at: 0.75, icon: 'image', label: (n) => (n > 1 ? '汇总输出…' : '打磨输出…') },
]

export const VIDEO_STAGES: { at: number; icon: UiIconName; label: string }[] = [
  { at: 0, icon: 'cloud', label: '已提交请求…' },
  { at: 0.18, icon: 'sparkles', label: '分镜构思…' },
  { at: 0.45, icon: 'film', label: '逐帧渲染…' },
  { at: 0.75, icon: 'loader', label: '编码输出…' },
]

export const LADDER_CAP = 1.1

/** Pure stage-ladder resolver, exported for tests (node environment, no DOM). */
export function resolveStage(
  elapsedMs: number,
  timeoutMs: number,
  count: number,
  stages: { at: number; icon: UiIconName; label: (count: number) => string }[] = STAGES,
): { icon: UiIconName; label: string; atMs: number; progress: number; overBudget: boolean } {
  const budget = Math.max(timeoutMs, 5_000)
  const capMs = budget * LADDER_CAP
  const ladder = stages.map((stage) => ({ ...stage, atMs: stage.at * budget }))
  const current = ladder.reduce((acc, stage) => (elapsedMs >= stage.atMs ? stage : acc), ladder[0])
  return {
    icon: current.icon,
    label: current.label(count),
    atMs: current.atMs,
    progress: Math.min(100, (elapsedMs / capMs) * 100),
    overBudget: elapsedMs > capMs,
  }
}

export const GenerationStages: React.FC<GenerationStagesProps> = ({ timeoutMs, count, stages }) => {
  const [elapsedMs, setElapsedMs] = useState(0)
  useEffect(() => {
    const started = performance.now()
    const timer = window.setInterval(() => {
      setElapsedMs(performance.now() - started)
    }, 250)
    return () => window.clearInterval(timer)
  }, [])

  const ladder = stages?.map((stage) => ({ ...stage, label: () => stage.label })) ?? STAGES
  const current = resolveStage(elapsedMs, timeoutMs, count, ladder)
  const seconds = Math.floor(elapsedMs / 1000)
  const budget = Math.max(timeoutMs, 5_000)
  const timelineSteps: AgentStep[] = ladder.map((stage, idx) => {
    const stageAtMs = stage.at * budget
    const nextAtMs = idx < ladder.length - 1 ? ladder[idx + 1].at * budget : Number.POSITIVE_INFINITY
    const status: AgentStep['status'] =
      elapsedMs >= nextAtMs ? 'done' : elapsedMs >= stageAtMs ? 'running' : 'pending'
    return {
      id: idx,
      title: stage.label(count),
      status,
    }
  })

  return (
    <div className="flex flex-col gap-2.5 w-full px-4 py-2" data-testid="generation-stages">
      <div className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-200 font-medium">
        <UiIcon name={current.icon} className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 generation-stage-icon" />
        <span key={current.atMs} className="generation-stage-label">{current.label}</span>
        <span className="ml-auto tabular-nums font-mono text-[11px] text-zinc-500 dark:text-zinc-400" title="已用时（估算自模型预算）">
          {seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`}
        </span>
      </div>

      {/* #28 AgentStepTimeline + #26 StreamingProgressBar */}
      <AgentStepTimeline steps={timelineSteps} compact className="px-0.5" />
      <StreamingProgressBar value={current.progress} status="streaming" />

      {current.overBudget && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300/90 leading-tight text-center">
          已超过模型常规预算，仍在等待上游响应——即将到达客户端上限并返回具体错误。
        </p>
      )}
    </div>
  )
}

interface GenerationPreviewProps {
  /** Aspect ratio hint from the requested size, e.g. "1536x1024". */
  size?: string
  /** True for video preview frame (16:9 default). */
  video?: boolean
  children?: React.ReactNode
}

function aspectOf(size?: string): string | undefined {
  const match = /^(\d+)x(\d+)$/.exec(size ?? '')
  if (!match) return undefined
  const w = Number(match[1])
  const h = Number(match[2])
  if (!(w > 0 && h > 0)) return undefined
  return `${w} / ${h}`
}

export const GenerationPreview: React.FC<GenerationPreviewProps> = ({ size, video, children }) => {
  const aspect = aspectOf(size) ?? (video ? '16 / 9' : undefined)
  return (
    <div
      className="oi-gen-glow relative w-full max-w-[300px] mx-auto rounded-2xl border border-emerald-500/25 dark:border-emerald-400/25 bg-zinc-100/80 dark:bg-zinc-800/50 overflow-hidden"
      style={aspect ? { aspectRatio: aspect, minHeight: 196 } : { minHeight: 196 }}
      data-testid="generation-preview"
    >
      <div className="absolute inset-0 generation-shimmer" />
      <div className="relative z-10 flex flex-col items-center justify-center gap-2 min-h-[196px] py-2">
        {children ?? (
          <UiIcon name="sparkles" className="w-5 h-5 text-emerald-500 generation-sparkle" />
        )}
      </div>
    </div>
  )
}
