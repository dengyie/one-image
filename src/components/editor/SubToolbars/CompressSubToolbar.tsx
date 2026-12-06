import React from 'react'
import { formatBytes as formatSize } from '../../../domain/format'
import { UiIcon } from '../../ui/UiIcon'
import { AlertBanner, SegmentedControl, Tag, ToggleSwitch } from '../../kit'
import { SUBTOOLBAR_PANEL_CLASS } from './shared'

interface CompressSubToolbarProps {
  currentMime: string
  quality: number
  estimatedBytes: number | null
  originalBytes: number
  stripMetadata: boolean
  isCheckingProvenance?: boolean
  provenanceResult?: { detected: boolean; note?: string } | null
  onMimeSelect: (mime: string) => void
  onQualityChange: (quality: number) => void
  onToggleStripMetadata: () => void
  onCheckProvenance: () => void
}

const FORMATS = [
  { label: 'WebP', value: 'image/webp' },
  { label: 'PNG', value: 'image/png' },
  { label: 'JPEG', value: 'image/jpeg' },
  { label: 'AVIF', value: 'image/avif' },
]

export const CompressSubToolbar: React.FC<CompressSubToolbarProps> = ({
  currentMime,
  quality,
  estimatedBytes,
  originalBytes,
  stripMetadata,
  isCheckingProvenance = false,
  provenanceResult,
  onMimeSelect,
  onQualityChange,
  onToggleStripMetadata,
  onCheckProvenance,
}) => {
  const ratio =
    estimatedBytes && originalBytes > 0
      ? Math.round(((originalBytes - estimatedBytes) / originalBytes) * 100)
      : null

  return (
    <div className={`oi-slide-up flex flex-col gap-2.5 p-3 rounded-2xl max-w-md w-full ${SUBTOOLBAR_PANEL_CLASS}`}>
      {/* Format pills (#265) + Live Estimated Size */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          size="sm"
          ariaLabel="导出格式"
          value={currentMime}
          onChange={onMimeSelect}
          options={FORMATS}
        />

        {estimatedBytes !== null && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/70 text-[11px] font-mono">
            <span className="text-zinc-700 dark:text-zinc-300">预估 {formatSize(estimatedBytes)}</span>
            {ratio !== null && ratio > 0 ? (
              <Tag label={`-${ratio}%`} tone="emerald" size="sm" />
            ) : ratio !== null && ratio < 0 ? (
              <Tag label={`+${Math.abs(ratio)}%`} tone="amber" size="sm" />
            ) : null}
          </div>
        )}
      </div>

      {/* Quality slider (hidden for PNG) */}
      {currentMime !== 'image/png' && (
        <div className="flex items-center gap-3 pt-0.5">
          <span className="text-[11px] text-zinc-600 dark:text-zinc-400 w-14">质量级别</span>
          <input
            type="range"
            min={10}
            max={100}
            aria-label="输出压缩质量"
            value={quality}
            onChange={(e) => onQualityChange(Number(e.target.value))}
            className="flex-1"
          />
          <span className="text-[11px] font-mono tabular-nums text-zinc-700 dark:text-zinc-300 w-9 text-right">
            {quality}%
          </span>
        </div>
      )}

      {/* Bottom toggles: Metadata (#67 ToggleSwitch) & Provenance Check */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 dark:border-zinc-800 pt-2 text-[11px]">
        <label className="flex items-center gap-2 cursor-pointer">
          <ToggleSwitch
            size="sm"
            checked={stripMetadata}
            onChange={onToggleStripMetadata}
            ariaLabel="抹除 EXIF / GPS 隐私元数据"
          />
          <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-200">
            <UiIcon name="shield-check" size={13} className="text-emerald-600 dark:text-emerald-400" />
            <span>抹除 EXIF / GPS</span>
          </span>
        </label>

        <button
          type="button"
          onClick={onCheckProvenance}
          disabled={isCheckingProvenance}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          {isCheckingProvenance ? (
            <span className="animate-spin inline-flex">
              <UiIcon name="loader" size={12} />
            </span>
          ) : (
            <UiIcon name="sparkles" size={12} className="text-amber-500" />
          )}
          <span>{provenanceResult ? (provenanceResult.detected ? '已检出 AI 信号' : '未检出 AI 信号') : '检测 AI 来源'}</span>
        </button>
      </div>

      {provenanceResult?.note && (
        <AlertBanner
          tone={provenanceResult.detected ? 'warning' : 'info'}
          title={provenanceResult.detected ? '检出隐形来源信号' : '检测说明'}
          description={provenanceResult.note}
        />
      )}
    </div>
  )
}
