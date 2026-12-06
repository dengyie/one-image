import React, { useEffect, useRef, useState } from 'react'
import type { Adjustments } from '../../../domain/editor-state'
import { UiIcon } from '../../ui/UiIcon'
import { SegmentedControl } from '../../kit'
import { SUBTOOLBAR_PANEL_CLASS } from './shared'

interface AdjustSubToolbarProps {
  adjustments: Adjustments
  onChange: (adjustments: Adjustments) => void
  /** Ends a live adjustment sweep so it becomes one undoable step. */
  onCommit: () => void
  onReset: () => void
}

const PRESETS: Array<{ label: string; values: Adjustments }> = [
  {
    label: '原图',
    values: { brightness: 0, contrast: 0, saturation: 0, sharpen: 0, blur: 0 },
  },
  {
    label: '鲜明',
    values: { brightness: 8, contrast: 15, saturation: 25, sharpen: 20, blur: 0 },
  },
  {
    label: '黑白',
    values: { brightness: 0, contrast: 25, saturation: -100, sharpen: 15, blur: 0 },
  },
  {
    label: '暖阳',
    values: { brightness: 6, contrast: 10, saturation: 18, sharpen: 0, blur: 0 },
  },
  {
    label: '冷调',
    values: { brightness: -4, contrast: 12, saturation: -15, sharpen: 10, blur: 0 },
  },
]

export const AdjustSubToolbar: React.FC<AdjustSubToolbarProps> = ({
  adjustments,
  onChange,
  onCommit,
  onReset,
}) => {
  const [activeTab, setActiveTab] = useState<'presets' | 'sliders'>('presets')
  const commitTimerRef = useRef<number | null>(null)

  // The unmount cleanup needs the latest onCommit without re-running the effect.
  const commitRef = useRef(onCommit)
  useEffect(() => {
    commitRef.current = onCommit
  }, [onCommit])

  const clearCommitTimer = () => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current)
      commitTimerRef.current = null
    }
  }

  // Sliders change continuously; the sweep ends when the pointer is released,
  // the key is lifted or the value settles, and that is one undoable step.
  const scheduleCommit = () => {
    clearCommitTimer()
    commitTimerRef.current = window.setTimeout(() => {
      commitTimerRef.current = null
      onCommit()
    }, 400)
  }

  const commitNow = () => {
    clearCommitTimer()
    onCommit()
  }

  // Switching tool or pressing Escape unmounts this panel mid-sweep. Commit
  // instead of clearing the timer: the adjustment is already visible on the
  // canvas, and dropping it would leave the undo tree out of sync with it.
  useEffect(
    () => () => {
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current)
        commitTimerRef.current = null
        commitRef.current()
      }
    },
    [],
  )

  const updateField = (field: keyof Adjustments, value: number) => {
    onChange({ ...adjustments, [field]: value })
    scheduleCommit()
  }

  return (
    <div
      className={`oi-slide-up flex flex-col gap-2.5 p-3 rounded-2xl max-w-sm w-full ${SUBTOOLBAR_PANEL_CLASS}`}
      onPointerUp={commitNow}
      onKeyUp={commitNow}
      onBlur={commitNow}
    >
      {/* Header: #265 SegmentedControl + Reset */}
      <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800 pb-2">
        <SegmentedControl
          size="sm"
          ariaLabel="调色视图切换"
          value={activeTab}
          onChange={(v) => setActiveTab(v as 'presets' | 'sliders')}
          options={[
            { value: 'presets', label: '滤镜预设', icon: 'sparkles' },
            { value: 'sliders', label: '画面微调', icon: 'sliders' },
          ]}
        />

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          title="重置为默认值"
        >
          <UiIcon name="refresh" size={12} />
          <span>重置</span>
        </button>
      </div>

      {activeTab === 'presets' ? (
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          {PRESETS.map((p) => {
            const isMatch =
              adjustments.brightness === p.values.brightness &&
              adjustments.contrast === p.values.contrast &&
              adjustments.saturation === p.values.saturation &&
              adjustments.sharpen === p.values.sharpen &&
              adjustments.blur === p.values.blur
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  onChange(p.values)
                  commitNow()
                }}
                className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-medium text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  isMatch
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 shadow-sm shadow-emerald-500/25'
                    : 'bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {p.label}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-2 py-0.5">
          {[
            { label: '亮度', field: 'brightness' as const, min: -100, max: 100 },
            { label: '对比度', field: 'contrast' as const, min: -100, max: 100 },
            { label: '饱和度', field: 'saturation' as const, min: -100, max: 100 },
            { label: '锐化', field: 'sharpen' as const, min: 0, max: 100 },
            { label: '模糊', field: 'blur' as const, min: 0, max: 20 },
          ].map(({ label, field, min, max }) => (
            <div key={field} className="flex items-center gap-3">
              <span className="w-12 text-[11px] text-zinc-600 dark:text-zinc-400">{label}</span>
              <input
                type="range"
                min={min}
                max={max}
                aria-label={label}
                value={adjustments[field]}
                onChange={(e) => updateField(field, Number(e.target.value))}
                className="flex-1"
              />
              <span className="w-8 text-[11px] text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                {adjustments[field]}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
