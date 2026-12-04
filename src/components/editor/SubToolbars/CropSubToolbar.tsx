import React from 'react'
import { ASPECT_RATIO_PRESETS } from '../../../domain/editor-state'
import { UiIcon } from '../../ui/UiIcon'
import { SegmentedControl } from '../../kit'
import { SUBTOOLBAR_PANEL_CLASS } from './shared'

interface CropSubToolbarProps {
  currentRatio: string
  onRatioSelect: (ratio: string) => void
  onRotate90: () => void
  onFlipH: () => void
  onFlipV: () => void
  onResetCrop: () => void
}

export const CropSubToolbar: React.FC<CropSubToolbarProps> = ({
  currentRatio,
  onRatioSelect,
  onRotate90,
  onFlipH,
  onFlipV,
  onResetCrop,
}) => {
  return (
    <div className={`oi-slide-up flex max-w-full items-center overflow-x-auto whitespace-nowrap [&>*]:shrink-0 gap-2 px-3 py-1.5 rounded-2xl ${SUBTOOLBAR_PANEL_CLASS}`}>
      {/* Ratio control (#265) */}
      <SegmentedControl
        size="sm"
        ariaLabel="裁剪比例预设"
        value={currentRatio}
        onChange={onRatioSelect}
        options={ASPECT_RATIO_PRESETS.map((p) => ({
          value: p.id,
          label: p.label,
        }))}
      />

      <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700/80 mx-0.5" />

      {/* Rotate & Flip */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={onRotate90}
          title="向右旋转 90°"
          aria-label="向右旋转 90 度"
          className="p-1.5 rounded-xl hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <UiIcon name="rotate-cw" size={16} />
        </button>
        <button
          type="button"
          onClick={onFlipH}
          title="水平镜像翻转"
          aria-label="水平镜像翻转"
          className="p-1.5 rounded-xl hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <UiIcon name="flip-horizontal" size={16} />
        </button>
        <button
          type="button"
          onClick={onFlipV}
          title="垂直镜像翻转"
          aria-label="垂直镜像翻转"
          className="p-1.5 rounded-xl hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <UiIcon name="flip-vertical" size={16} />
        </button>
      </div>

      <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700/80 mx-0.5" />

      {/* Reset */}
      <button
        type="button"
        onClick={onResetCrop}
        title="重置裁剪为全图"
        className="px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        还原全图
      </button>
    </div>
  )
}
