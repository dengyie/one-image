import React, { useState } from 'react'
import { formatBytes } from '../../domain/format'
import { UiIcon } from '../ui/UiIcon'
import { LiquidGlass, Tag } from '../kit'

/**
 * One entry of the multi-image working set: a user-loaded image with its own
 * decoupled session.
 */
export interface OpenImageItem {
  rootId: string
  name: string
  width: number
  height: number
  size: number
  url: string
}

interface ImageListPanelProps {
  images: OpenImageItem[]
  activeRootId: string | null
  /** While an erase run owns the active session, switching/closing is blocked. */
  disabled?: boolean
  onSelect: (rootId: string) => void
  onClose: (rootId: string) => void
}

/**
 * Left-side working-set rail (已查 awesome-ui registry 无对应垂直缩略图工作集组件，
 * 外壳采用 #216 LiquidGlass + #70 Tag，交互逻辑自研).
 */
export const ImageListPanel: React.FC<ImageListPanelProps> = ({
  images,
  activeRootId,
  disabled = false,
  onSelect,
  onClose,
}) => {
  const [mobileExpanded, setMobileExpanded] = useState(false)
  if (images.length < 2) return null

  return (
    <aside
      data-testid="image-list-panel"
      className={`absolute left-3 top-20 z-30 flex flex-col ${
        mobileExpanded ? 'bottom-28 w-[96px] sm:w-[108px]' : 'sm:bottom-28 sm:w-[108px]'
      } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
    >
      {/* Mobile compact toggle when collapsed so canvas is not occluded */}
      {!mobileExpanded && (
        <button
          type="button"
          onClick={() => setMobileExpanded(true)}
          aria-label={`展开多图列表 (${images.length})`}
          className="sm:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/88 dark:bg-zinc-900/85 border border-stone-300/75 dark:border-white/12 shadow-md text-[11px] font-medium text-zinc-800 dark:text-zinc-100 backdrop-blur-xl cursor-pointer"
        >
          <UiIcon name="image" size={13} className="text-emerald-600 dark:text-emerald-400" />
          <span>{images.length} 图</span>
        </button>
      )}

      <LiquidGlass
        variant="card"
        intensity="regular"
        padding="none"
        interactive={false}
        glareOpacity={0.12}
        contentClassName="flex flex-col"
        className={`h-full rounded-2xl overflow-hidden ${mobileExpanded ? 'flex' : 'hidden sm:flex'}`}
      >
        <div className="flex items-center justify-between px-2.5 pt-2 pb-1.5 border-b border-zinc-200/70 dark:border-zinc-800/80 shrink-0">
          <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">图片</span>
          <div className="flex items-center gap-1">
            <Tag label={String(images.length)} tone="neutral" size="sm" />
            <button
              type="button"
              aria-label="收起图片列表"
              onClick={() => setMobileExpanded(false)}
              className="sm:hidden rounded p-0.5 text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
            >
              <UiIcon name="x" size={11} />
            </button>
          </div>
        </div>
        <div data-testid="image-list-scroll" className="flex-1 min-h-0 overflow-y-auto p-1.5 flex flex-col gap-1.5">
          {images.map((img) => {
            const active = img.rootId === activeRootId
            return (
              <div key={img.rootId} className="relative group/thumb shrink-0">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelect(img.rootId)}
                  title={`${img.name} · ${img.width}×${img.height} · ${formatBytes(img.size)}`}
                  className={`w-full text-left rounded-xl p-1 transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    active
                      ? 'bg-emerald-50/90 dark:bg-zinc-800/90 border-emerald-500/70 shadow-sm shadow-emerald-500/15'
                      : 'bg-white/50 dark:bg-zinc-800/35 border-transparent hover:bg-white/90 dark:hover:bg-zinc-800/70 hover:border-zinc-200 dark:hover:border-zinc-700'
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.name}
                    className={`w-full aspect-[4/3] object-cover rounded-lg ${
                      active ? 'ring-1 ring-emerald-500/70' : 'ring-1 ring-zinc-200/70 dark:ring-white/5'
                    }`}
                  />
                  <div className="px-0.5 pt-1 pb-0.5">
                    <div
                      className={`text-[10px] truncate font-medium ${
                        active ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {img.name}
                    </div>
                    <div className="text-[9px] text-zinc-500 dark:text-zinc-400 font-mono">
                      {img.width}×{img.height}
                    </div>
                  </div>
                </button>
                {images.length > 1 && (
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`关闭 ${img.name}`}
                    title="从工作区移除"
                    onClick={(e) => {
                      e.stopPropagation()
                      onClose(img.rootId)
                    }}
                    className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center rounded-full bg-zinc-700/90 dark:bg-zinc-700 hover:bg-rose-500 text-white shadow-md transition-all opacity-90 sm:opacity-0 sm:group-hover/thumb:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer"
                  >
                    <UiIcon name="x" size={11} />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </LiquidGlass>
    </aside>
  )
}
